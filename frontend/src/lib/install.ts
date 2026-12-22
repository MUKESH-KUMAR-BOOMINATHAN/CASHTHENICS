/**
 * "Install the app" support. Which help to show depends on where the page is open:
 * some browsers offer a one-tap install prompt, iPhones only have Share > Add to Home
 * Screen, and in-app browsers (Instagram, Facebook, other Android web views) cannot
 * install at all, so the user must open the link in their real browser first.
 */
import { useEffect, useState, useSyncExternalStore } from "react";

export type InstallMode =
  | "installed" // already running as the installed app
  | "in-app-android" // inside Instagram/Facebook/a web view on Android: open in Chrome first
  | "in-app-ios" // inside Instagram/Facebook etc. on iPhone: open in Safari first
  | "prompt" // the browser offered a one-tap install (Chrome, Edge, Samsung Internet)
  | "ios" // iPhone/iPad: Share > Add to Home Screen
  | "samsung" // Samsung Internet without a prompt: menu > Add page to > Home screen
  | "android" // other Android browsers without a prompt: menu > Install app / Add to Home screen
  | "desktop"; // computer without a prompt: browser menu > Apps > Install

export interface InstallEnv {
  userAgent: string;
  standalone: boolean; // display-mode: standalone, or iOS navigator.standalone
  canPrompt: boolean; // a beforeinstallprompt event is waiting
  maxTouchPoints: number; // tells an iPad (which reports itself as a Mac) from a real Mac
}

const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|FBIOS|Line\/|LinkedInApp|Snapchat|Twitter|musical_ly|Bytedance|WhatsApp/i;

export function detectInstallMode(env: InstallEnv): InstallMode {
  const ua = env.userAgent;
  if (env.standalone) return "installed";
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && env.maxTouchPoints > 1);
  const isAndroid = /Android/.test(ua);
  if (IN_APP.test(ua)) return isIOS ? "in-app-ios" : isAndroid ? "in-app-android" : "desktop";
  if (isAndroid && /; wv\)/.test(ua)) return "in-app-android"; // generic Android web view
  if (env.canPrompt) return "prompt";
  if (isIOS) return "ios";
  if (isAndroid) return /SamsungBrowser/.test(ua) ? "samsung" : "android";
  return "desktop";
}

/** An Android link that asks the phone to open this page in Chrome, falling back to the page itself. */
export function chromeIntentUrl(href: string): string {
  const u = new URL(href);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`;
}

// ---------- browser state ----------

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Call once at startup: the browser fires beforeinstallprompt early and only once per page load. */
export function captureInstallPrompt() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // we show our own button instead of the browser's mini-bar
    deferred = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installedNow = true;
    notify();
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function isStandalone() {
  return (
    installedNow ||
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

const currentMode = () =>
  detectInstallMode({
    userAgent: navigator.userAgent,
    standalone: isStandalone(),
    canPrompt: deferred !== null,
    maxTouchPoints: navigator.maxTouchPoints || 0,
  });

const DISMISS_KEY = "ct.install-hint-dismissed";

/** Install state for the current page, plus the one-tap prompt when the browser allows it. */
export function useInstall() {
  const mode = useSyncExternalStore(subscribe, currentMode, () => "desktop" as InstallMode);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  // An installed copy opened in a tab still reports "browser" mode; re-check when it changes.
  useEffect(() => {
    const mq = window.matchMedia?.("(display-mode: standalone)");
    mq?.addEventListener?.("change", notify);
    return () => mq?.removeEventListener?.("change", notify);
  }, []);

  async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
    const e = deferred;
    if (!e) return "unavailable";
    await e.prompt();
    const { outcome } = await e.userChoice;
    deferred = null; // a prompt can be used only once
    notify();
    return outcome;
  }

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* private mode: just hide for this visit */
    }
    setDismissed(true);
  }

  return { mode, dismissed, dismiss, promptInstall };
}
