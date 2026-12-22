import { describe, expect, it } from "vitest";
import { chromeIntentUrl, detectInstallMode, type InstallEnv } from "./install";

const UA = {
  androidChrome: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  androidWebView: "Mozilla/5.0 (Linux; Android 13; RMX3630 Build/TP1A.220905.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36",
  androidInstagram: "Mozilla/5.0 (Linux; Android 14; 23021RAAEG Build/UKQ1.230917.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 357.0.0.0.0 Android",
  androidFacebook: "Mozilla/5.0 (Linux; Android 12; SM-A125F Build/SP1A.210812.016; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0.0.0;]",
  samsung: "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
  iphoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
  iphoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  iphoneInstagram: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.0 (iPhone14,5; iOS 17_5)",
  ipadAsMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
  windowsEdge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
};

const env = (userAgent: string, extra: Partial<InstallEnv> = {}): InstallEnv => ({
  userAgent,
  standalone: false,
  canPrompt: false,
  maxTouchPoints: 0,
  ...extra,
});

describe("detectInstallMode", () => {
  it("says installed when running as the app, whatever the browser", () => {
    expect(detectInstallMode(env(UA.androidChrome, { standalone: true, canPrompt: true }))).toBe("installed");
    expect(detectInstallMode(env(UA.iphoneSafari, { standalone: true }))).toBe("installed");
  });

  it("sends Android in-app browsers to Chrome, even if a prompt exists", () => {
    expect(detectInstallMode(env(UA.androidInstagram, { canPrompt: true }))).toBe("in-app-android");
    expect(detectInstallMode(env(UA.androidFacebook))).toBe("in-app-android");
    expect(detectInstallMode(env(UA.androidWebView))).toBe("in-app-android");
  });

  it("sends iPhone in-app browsers to Safari", () => {
    expect(detectInstallMode(env(UA.iphoneInstagram, { maxTouchPoints: 5 }))).toBe("in-app-ios");
  });

  it("uses the one-tap prompt when the browser offers it", () => {
    expect(detectInstallMode(env(UA.androidChrome, { canPrompt: true }))).toBe("prompt");
    expect(detectInstallMode(env(UA.samsung, { canPrompt: true }))).toBe("prompt");
    expect(detectInstallMode(env(UA.windowsEdge, { canPrompt: true }))).toBe("prompt");
  });

  it("falls back to menu steps on Android without a prompt", () => {
    expect(detectInstallMode(env(UA.androidChrome))).toBe("android");
    expect(detectInstallMode(env(UA.samsung))).toBe("samsung");
  });

  it("shows Add to Home Screen steps on iPhone and iPad", () => {
    expect(detectInstallMode(env(UA.iphoneSafari, { maxTouchPoints: 5 }))).toBe("ios");
    expect(detectInstallMode(env(UA.iphoneChrome, { maxTouchPoints: 5 }))).toBe("ios");
    expect(detectInstallMode(env(UA.ipadAsMac, { maxTouchPoints: 5 }))).toBe("ios");
  });

  it("treats a real Mac or Windows PC without a prompt as desktop", () => {
    expect(detectInstallMode(env(UA.ipadAsMac, { maxTouchPoints: 0 }))).toBe("desktop");
    expect(detectInstallMode(env(UA.windowsEdge))).toBe("desktop");
  });
});

describe("chromeIntentUrl", () => {
  it("opens the same page in Chrome with the page itself as fallback", () => {
    const url = chromeIntentUrl("https://cashthenics.onrender.com/signup?x=1");
    expect(url).toBe(
      "intent://cashthenics.onrender.com/signup?x=1#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fcashthenics.onrender.com%2Fsignup%3Fx%3D1;end",
    );
  });
});
