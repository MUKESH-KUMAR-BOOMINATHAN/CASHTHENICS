import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { onlineManager, QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { BrowserRouter } from "react-router-dom";
import { registerSW } from "virtual:pwa-register";
import { ApiError, NetworkError } from "./lib/api";
import { captureInstallPrompt } from "./lib/install";
import { OFFLINE_CACHE_VERSION, OFFLINE_MAX_AGE, offlinePersister } from "./lib/persist";
import App from "./App";
import "./index.css";

// React Query v5 assumes it starts online and only reacts to later online/offline events. Start from the
// real state, so an app opened without internet pauses its refreshes instead of failing them.
onlineManager.setOnline(navigator.onLine);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: true, // coming back to the app shows fresh numbers
      retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
      refetchOnReconnect: true, // failed refetches keep the last good data on screen
      // Never drop unused data from memory, or it would drop out of the offline copy too. This must be
      // Infinity, not OFFLINE_MAX_AGE: browser timers overflow above ~24.8 days and would fire at once,
      // discarding every query no screen is showing (found in the offline end-to-end test, 24 Dec 2026).
      gcTime: Infinity,
    },
  },
});

/**
 * Installed-app updates. Without this, a phone can keep running an old cached
 * version after a new deploy ("my fix isn't showing"). In autoUpdate mode the new
 * version activates and the page reloads once into it.
 */
if ("serviceWorker" in navigator) {
  registerSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => {
        if (navigator.onLine) registration.update().catch(() => {});
      };
      setInterval(check, 30 * 60 * 1000);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") check();
      });
    },
  });
}

// The browser offers its one-tap install prompt early and only once per load, so listen before React renders.
captureInstallPrompt();

// Silence unhandled NetworkError rejections from fire-and-forget calls; the UI already shows a banner.
window.addEventListener("unhandledrejection", (e) => {
  if (e.reason instanceof NetworkError) e.preventDefault();
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: offlinePersister,
        maxAge: OFFLINE_MAX_AGE,
        buster: OFFLINE_CACHE_VERSION,
        // Save every query that holds a server answer, including ones whose latest refresh failed while
        // offline (they still hold the last good data). Queries that never loaded are not saved.
        dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.data !== undefined },
      }}
    >
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </PersistQueryClientProvider>
  </StrictMode>,
);
