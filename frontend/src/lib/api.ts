/**
 * API client. The access token lives only in memory (never localStorage);
 * the refresh token is an httpOnly cookie the browser sends to /api/auth only.
 *
 * Important distinction: "signed out" (the server said 401) is not the same as
 * "can't reach the server" (offline, tunnel down, server restarting). The second
 * must never sign the user out; the app shows a "reconnecting" state instead.
 */

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** Thrown when the phone is offline or the server can't be reached. */
export class NetworkError extends Error {
  constructor(message = "Can't reach Cashthenics right now. Check your connection — we'll keep trying.") {
    super(message);
  }
}

/** Gateway/proxy errors (e.g. Cloudflare 502/530) mean "server unreachable", not "request rejected". */
function isUnreachableStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504 || (status >= 520 && status <= 530);
}

/** fetch with a time limit, so a hung connection (dying tunnel, sleeping server) can't freeze the app. */
function fetchWithTimeout(url: string, init?: RequestInit, ms?: number): Promise<Response>;
function fetchWithTimeout<T>(url: string, init: RequestInit, ms: number, read: (r: Response) => Promise<T>): Promise<T>;
function fetchWithTimeout<T>(url: string, init: RequestInit = {}, ms = 15000, read?: (r: Response) => Promise<T>) {
  const ctrl = new AbortController();
  const outer = init.signal;
  const onAbort = () => ctrl.abort();
  outer?.addEventListener("abort", onAbort);
  const timer = setTimeout(() => ctrl.abort(new DOMException("timeout", "TimeoutError")), ms);
  const request = fetch(url, { ...init, signal: ctrl.signal });
  const result = read ? request.then(read) : request;
  return result.finally(() => {
    clearTimeout(timer);
    outer?.removeEventListener("abort", onAbort);
  });
}

// ---------- reachability ----------
let reachable = true;
const reachListeners = new Set<(ok: boolean) => void>();

export function onReachabilityChange(fn: (ok: boolean) => void): () => void {
  reachListeners.add(fn);
  return () => reachListeners.delete(fn);
}

export function isReachable(): boolean {
  return reachable;
}

function setReachable(ok: boolean) {
  if (ok !== reachable) {
    reachable = ok;
    reachListeners.forEach((fn) => fn(ok));
  }
}

/** Lightweight check used by the "reconnecting" screens. */
export async function ping(): Promise<boolean> {
  try {
    const r = await fetchWithTimeout("/api/health", { cache: "no-store" }, 6000);
    const ok = r.ok;
    setReachable(ok);
    return ok;
  } catch {
    setReachable(false);
    return false;
  }
}

// ---------- session ----------
let accessToken: string | null = null;
export type RefreshResult = "ok" | "signed_out" | "unreachable";
let refreshing: Promise<RefreshResult> | null = null;
const listeners = new Set<(signedIn: boolean) => void>();

export function onAuthChange(fn: (signedIn: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setAccessToken(token: string | null) {
  accessToken = token;
  listeners.forEach((fn) => fn(token !== null));
}

export function hasToken(): boolean {
  return accessToken !== null;
}

/**
 * Renew the session from the refresh cookie. Concurrent callers share one request.
 * At app launch pass a long timeout: a free-plan server that has been idle can take up to a minute to wake.
 */
export function refreshSession(timeoutMs = 10000): Promise<RefreshResult> {
  if (!refreshing) {
    refreshing = fetchWithTimeout("/api/auth/refresh", { method: "POST", credentials: "same-origin", cache: "no-store" }, timeoutMs,
      async (r): Promise<RefreshResult> => {
        // Finish the response even on a signed-out launch. Keep the timeout active through body reads.
        const body = await r.text();
        if (!r.ok && r.status !== 401) {
          setReachable(false);
          return "unreachable";
        }
        if (!r.ok) {
          setReachable(true);
          setAccessToken(null);
          return "signed_out";
        }
        const data = JSON.parse(body);
        if (typeof data?.access_token !== "string" || !data.access_token) throw new Error("Invalid session response");
        setReachable(true);
        setAccessToken(data.access_token);
        return "ok";
      })
      .catch((): RefreshResult => {
        setReachable(false);
        return "unreachable";
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

async function readError(r: Response): Promise<string> {
  try {
    const data = await r.json();
    if (typeof data.detail === "string") return data.detail;
  } catch {
    /* not JSON */
  }
  if (r.status === 429) return "Too many tries. Please wait a minute and try again.";
  if (r.status >= 500) return "Something went wrong on our side. Please try again in a moment.";
  return "That didn't work. Please try again.";
}

export async function api<T = unknown>(
  path: string,
  init: { method?: string; body?: unknown; signal?: AbortSignal } = {},
  retried = false,
): Promise<T> {
  const headers: Record<string, string> = {};
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;
  let r: Response;
  try {
    r = await fetchWithTimeout(`/api${path}`, {
      method: init.method ?? "GET",
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      credentials: "same-origin",
      cache: "no-store",
      signal: init.signal,
    });
  } catch (e) {
    // A caller's own cancel is passed through; our timeout counts as "unreachable".
    if ((e as Error).name === "AbortError" && init.signal?.aborted) throw e;
    setReachable(false);
    throw new NetworkError();
  }
  if (isUnreachableStatus(r.status)) {
    setReachable(false);
    throw new NetworkError();
  }
  setReachable(true);
  if (r.status === 401 && !retried && !path.startsWith("/auth/")) {
    const result = await refreshSession();
    if (result === "ok") return api<T>(path, init, true);
    if (result === "unreachable") throw new NetworkError();
  }
  if (!r.ok) throw new ApiError(await readError(r), r.status);
  if (r.status === 204) return undefined as T;
  return (await r.json()) as T;
}

/** Download a file from an authenticated endpoint. */
export async function downloadFile(path: string, fallbackName: string, retried = false): Promise<void> {
  const r = await fetchWithTimeout(`/api${path}`, {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    credentials: "same-origin",
    cache: "no-store",
  }).catch(() => {
    throw new NetworkError();
  });
  if (isUnreachableStatus(r.status)) throw new NetworkError();
  if (r.status === 401 && !retried && (await refreshSession()) === "ok") return downloadFile(path, fallbackName, true);
  if (!r.ok) throw new ApiError(await readError(r), r.status);
  const name = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") ?? "")?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Returns { verificationRequired: true } when the server wants an emailed code before it will sign the user in. */
export async function signIn(path: "/auth/login" | "/auth/register", body: unknown): Promise<{ verificationRequired: boolean; email?: string }> {
  const data = await api<{ access_token?: string; verification_required?: boolean; email?: string }>(path, { method: "POST", body });
  if (data.verification_required) return { verificationRequired: true, email: data.email };
  setAccessToken(data.access_token ?? null);
  return { verificationRequired: false };
}

export async function verifyEmail(email: string, code: string) {
  const data = await api<{ access_token: string }>("/auth/verify-email", { method: "POST", body: { email, code } });
  setAccessToken(data.access_token);
}

export async function resendCode(email: string) {
  await api("/auth/resend-code", { method: "POST", body: { email } });
}

/** Ask for a password reset code. The server answers the same way whether or not the email has an account. */
export async function forgotPassword(email: string) {
  await api("/auth/forgot-password", { method: "POST", body: { email } });
}

/** Set a new password with the emailed code. Signs out every other device and signs in here. */
export async function resetPassword(email: string, code: string, password: string) {
  const data = await api<{ access_token: string }>("/auth/reset-password", { method: "POST", body: { email, code, password } });
  setAccessToken(data.access_token);
}

export async function signOut() {
  try {
    await api("/auth/logout", { method: "POST" });
  } finally {
    setAccessToken(null);
  }
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError || e instanceof NetworkError) return e.message;
  return "Something went wrong. Please try again.";
}
