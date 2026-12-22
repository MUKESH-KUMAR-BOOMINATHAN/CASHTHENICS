import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { isReachable, onReachabilityChange, ping } from "../lib/api";
import { flushQueue, pending } from "../lib/offline";
import { lastSyncedAt, useRefreshAll } from "../lib/queries";
import { savedAtLabel } from "../lib/format";
import { useQueryClient } from "@tanstack/react-query";
import { tap } from "../lib/haptics";
import { useAddExpense } from "./AddExpense";
import { useToast } from "./Toast";

const icons = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  money: "M3 7h18v12H3zM3 11h18M7 15h3",
  habits: "M5 12l4 4L19 6",
  wrapped: "M12 3l2.6 5.6L20 9.3l-4 4.1.9 5.8L12 16.6 7.1 19.2l.9-5.8-4-4.1 5.4-.7z",
};

function Icon({ d, active }: { d: string; active: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.4 : 1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

function Tab({ to, label, d }: { to: string; label: string; d: string }) {
  return (
    <NavLink
      to={to}
      end={to === "/"}
      onClick={() => tap(6)}
      className={({ isActive }) =>
        `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${isActive ? "text-brand" : "text-faint"}`
      }
    >
      {({ isActive }) => (
        <>
          <span className={`grid h-7 w-12 place-items-center rounded-full ${isActive ? "bg-brand-soft" : ""}`}>
            <Icon d={d} active={isActive} />
          </span>
          {label}
        </>
      )}
    </NavLink>
  );
}

export default function Layout() {
  const { openAdd } = useAddExpense();
  const [online, setOnline] = useState(navigator.onLine);
  const [queued, setQueued] = useState(pending().length);
  const refreshAll = useRefreshAll();
  const toast = useToast();
  const qc = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();

  // Home-screen shortcut "Add expense" opens /?add=1
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("add") === "1") {
      navigate(location.pathname, { replace: true });
      openAdd();
    }
  }, [location, navigate, openAdd]);

  // Server reachability (tunnel down, server restarting): banner + automatic retry, never a sign-out.
  const [serverOk, setServerOk] = useState(isReachable());
  useEffect(() => onReachabilityChange(setServerOk), []);
  useEffect(() => {
    if (serverOk) return;
    const t = window.setInterval(async () => {
      if (await ping()) {
        await flushQueue();
        refreshAll();
      }
    }, 5000);
    return () => window.clearInterval(t);
    // refreshAll only wraps the stable query client; re-running on its identity would reset the timer every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverOk]);

  useEffect(() => {
    const sync = async () => {
      const n = await flushQueue();
      if (n > 0) {
        await refreshAll();
        toast({ message: `Back online. Synced ${n} expense${n === 1 ? "" : "s"}.` });
      }
    };
    const up = () => {
      setOnline(true);
      sync();
    };
    const down = () => setOnline(false);
    const changed = () => setQueued(pending().length);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    window.addEventListener("ct-queue-changed", changed);
    sync();
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
      window.removeEventListener("ct-queue-changed", changed);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      {(!online || !serverOk || queued > 0) && (
        <div role="status" className="safe-top sticky top-0 z-30 bg-warn-soft px-4 py-2 text-center text-sm text-warn">
          {!online
            ? `You're offline${savedAtLabel(lastSyncedAt(qc))}. Expenses you add are kept on this phone.`
            : !serverOk
              ? `Can't reach Cashthenics${savedAtLabel(lastSyncedAt(qc))}. Reconnecting… expenses you add are kept on this phone.`
              : `Syncing ${queued} saved expense${queued === 1 ? "" : "s"}…`}
        </div>
      )}
      <main className="flex-1 pb-28">
        <Outlet />
      </main>
      <nav
        aria-label="Main"
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md border-t border-line bg-surface/95 backdrop-blur"
      >
        <div className="flex items-center px-1">
          <Tab to="/" label="Home" d={icons.home} />
          <Tab to="/money" label="Money" d={icons.money} />
          <div className="flex flex-1 justify-center">
            <button
              onClick={() => {
                tap();
                openAdd();
              }}
              aria-label="Add expense"
              className="-mt-6 grid h-16 w-16 place-items-center rounded-full bg-brand text-brand-ink shadow-lg ring-4 ring-bg active:scale-95"
            >
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          </div>
          <Tab to="/habits" label="Habits" d={icons.habits} />
          <Tab to="/wrapped" label="Wrapped" d={icons.wrapped} />
        </div>
      </nav>
    </div>
  );
}
