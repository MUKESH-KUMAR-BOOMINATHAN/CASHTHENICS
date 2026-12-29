import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useIsRestoring, useQueryClient } from "@tanstack/react-query";
import { onAuthChange, refreshSession } from "./lib/api";
import { keys, prefetchForOffline, useMe } from "./lib/queries";
import { flushQueue } from "./lib/offline";
import { clearOfflineCopy, requestPersistentStorage } from "./lib/persist";
import { AddExpenseProvider } from "./components/AddExpense";
import { ToastProvider } from "./components/Toast";
import Layout from "./components/Layout";
import { Button, Spinner } from "./components/ui";
import Home from "./pages/Home";
import { ForgotPassword, Login, Signup, Welcome } from "./pages/Auth";
import Onboarding from "./pages/Onboarding";
import Privacy from "./pages/Privacy";

const Money = lazy(() => import("./pages/Money"));
const Habits = lazy(() => import("./pages/Habits"));
const Wrapped = lazy(() => import("./pages/Wrapped"));
const WrappedStory = lazy(() => import("./pages/WrappedStory"));
const Settings = lazy(() => import("./pages/Settings"));

/** Launch screen. If loading takes more than a few seconds, explain why instead of looking stuck. */
function Splash({ wakingHint = false }: { wakingHint?: boolean }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!wakingHint) return;
    const t = window.setTimeout(() => setSlow(true), 4000);
    return () => window.clearTimeout(t);
  }, [wakingHint]);
  return (
    <div className="mx-auto grid min-h-dvh max-w-md place-items-center px-8 text-center text-brand">
      <div className="flex flex-col items-center gap-3">
        <img src="/icon.svg" alt="" width={56} height={56} className="rounded-2xl" />
        <Spinner />
        {slow && (
          <div role="status" className="mt-2 text-ink">
            <p className="font-semibold">Waking up Cashthenics…</p>
            <p className="mt-1 text-sm text-muted">After a quiet spell this can take up to a minute. Thanks for waiting.</p>
          </div>
        )}
      </div>
    </div>
  );
}

/** How long the first session check may take at launch: covers a free-plan server waking from sleep. */
const LAUNCH_TIMEOUT_MS = 60_000;

/** Shown when the server can't be reached at launch. Retries by itself; never signs the user out. */
function Reconnecting({ onRetry }: { onRetry: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="mx-auto grid min-h-dvh max-w-md place-items-center px-8 text-center">
      <div className="flex flex-col items-center gap-3">
        <img src="/icon.svg" alt="" width={56} height={56} className="rounded-2xl" />
        <h1 className="mt-2 text-xl font-bold">Reconnecting…</h1>
        <p className="text-muted">
          We can't reach Cashthenics right now. Your data is safe. This screen will retry on its own as soon as the connection is back.
        </p>
        <Button
          variant="secondary"
          className="mt-2"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            await onRetry();
            setBusy(false);
          }}
        >
          Try now
        </Button>
      </div>
    </div>
  );
}

export default function App() {
  const [auth, setAuth] = useState<"checking" | "in" | "out" | "unreachable">("checking");
  const qc = useQueryClient();

  const settle = useCallback((result: Awaited<ReturnType<typeof refreshSession>>) => {
    setAuth(result === "ok" ? "in" : result === "signed_out" ? "out" : "unreachable");
  }, []);

  // One quick attempt: used by the reconnecting screen's own retries.
  const boot = useCallback(async () => settle(await refreshSession()), [settle]);

  // At launch, a sleeping server may hold the request or answer 502/503 while it wakes.
  // Keep trying quietly (behind the "waking up" splash) for up to a minute before showing an error.
  const launch = useCallback(async () => {
    const deadline = Date.now() + LAUNCH_TIMEOUT_MS;
    let result = await refreshSession(LAUNCH_TIMEOUT_MS);
    while (result === "unreachable" && navigator.onLine && deadline - Date.now() > 3000) {
      await new Promise((r) => setTimeout(r, 2000));
      result = await refreshSession(deadline - Date.now());
    }
    settle(result);
  }, [settle]);

  useEffect(() => {
    const off = onAuthChange((signedIn) => {
      setAuth(signedIn ? "in" : "out");
      if (!signedIn) {
        qc.clear(); // never keep one person's numbers in memory after sign-out or an expired session
        void clearOfflineCopy(); // ...or in the offline copy on the phone
      }
    });
    launch();
    return () => {
      off();
    };
  }, [qc, launch]);

  // While unreachable at launch: retry every 5 seconds and whenever the phone comes back online.
  useEffect(() => {
    if (auth !== "unreachable") return;
    const t = window.setInterval(boot, 5000);
    window.addEventListener("online", boot);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("online", boot);
    };
  }, [auth, boot]);

  // Back online after opening with the offline copy: send queued expenses, then refresh every screen.
  const prevAuth = useRef(auth);
  useEffect(() => {
    if (prevAuth.current === "unreachable" && auth === "in") {
      void flushQueue()
        .catch(() => 0)
        .then(() => qc.invalidateQueries());
    }
    prevAuth.current = auth;
  }, [auth, qc]);

  // Without internet, open the normal screens from the copy saved on this phone (spec R7),
  // as long as one exists. The server stays the real copy; changes wait until reconnecting.
  const restoring = useIsRestoring();
  const hasOfflineCopy = !restoring && qc.getQueryData(keys.me) !== undefined;

  return (
    <ToastProvider>
      {auth === "checking" || (auth === "unreachable" && restoring) ? (
        <Splash wakingHint />
      ) : auth === "unreachable" ? (
        hasOfflineCopy ? <SignedIn offline /> : <Reconnecting onRetry={boot} />
      ) : auth === "out" ? (
        <Routes>
          <Route path="/" element={<Welcome />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/forgot" element={<ForgotPassword />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      ) : (
        <SignedIn />
      )}
    </ToastProvider>
  );
}

function SignedIn({ offline = false }: { offline?: boolean }) {
  const { data: me, isLoading, error, refetch } = useMe();
  const qc = useQueryClient();

  // Online and signed in: keep the offline copy topped up and ask the browser to protect it.
  useEffect(() => {
    if (offline || !me?.profile.onboarded) return;
    void requestPersistentStorage();
    const topUp = () => {
      if (navigator.onLine) void prefetchForOffline(qc);
    };
    const onVisible = () => document.visibilityState === "visible" && topUp();
    topUp();
    window.addEventListener("online", topUp);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", topUp);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [offline, qc, me?.profile.onboarded]);

  if (error && !me) return <Reconnecting onRetry={() => void refetch()} />;
  if (isLoading || !me) return <Splash />;
  if (!me.profile.onboarded) return <Onboarding me={me} />;
  return (
    <AddExpenseProvider>
      <Suspense fallback={<Splash />}>
        <Routes>
          <Route path="/wrapped/:kind/:id" element={<WrappedStory />} />
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/money" element={<Money />} />
            <Route path="/habits" element={<Habits />} />
            <Route path="/wrapped" element={<Wrapped />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/privacy" element={<Privacy />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AddExpenseProvider>
  );
}
