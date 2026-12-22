import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import { registerSW } from "virtual:pwa-register";
import { ApiError, NetworkError } from "./lib/api";
import { captureInstallPrompt } from "./lib/install";
import App from "./App";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: true, // coming back to the app shows fresh numbers
      retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
      refetchOnReconnect: true, // failed refetches keep the last good data on screen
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
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
