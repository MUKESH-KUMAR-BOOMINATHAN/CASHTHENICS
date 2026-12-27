import { afterEach, expect, it, vi } from "vitest";
import { hasToken, refreshSession, setAccessToken } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
  setAccessToken(null);
});

it("finishes the signed-out response and shares a single request", async () => {
  setAccessToken("old");
  const response = new Response("signed out", { status: 401 });
  const request = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", request);
  expect(await Promise.all([refreshSession(), refreshSession()])).toEqual(["signed_out", "signed_out"]);
  expect(request).toHaveBeenCalledTimes(1);
  expect(response.bodyUsed).toBe(true);
  expect(hasToken()).toBe(false);
});

it("keeps the session during temporary failures and retries", async () => {
  setAccessToken("old");
  const request = vi.fn().mockResolvedValueOnce(new Response("busy", { status: 429 }))
    .mockResolvedValueOnce(new Response("{}"))
    .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: "new" })));
  vi.stubGlobal("fetch", request);
  expect(await refreshSession()).toBe("unreachable");
  expect(await refreshSession()).toBe("unreachable");
  expect(hasToken()).toBe(true);
  expect(await refreshSession()).toBe("ok");
});

it("times out even when headers arrive but the body stalls", async () => {
  vi.stubGlobal("fetch", async (_url: string, { signal }: RequestInit) => ({
    text: () => new Promise((_, reject) => signal?.addEventListener("abort", () => reject(signal.reason))),
  }));
  expect(await refreshSession(20)).toBe("unreachable");
});
