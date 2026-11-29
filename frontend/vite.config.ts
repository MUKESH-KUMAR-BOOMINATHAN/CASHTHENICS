/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: false, // registered in main.tsx so we can also check for updates regularly
      includeAssets: ["icon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Cashthenics",
        short_name: "Cashthenics",
        description: "Money and habits, sorted. Built for life in a PG.",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#f6f5f1",
        theme_color: "#0f5f56",
        lang: "en-IN",
        categories: ["finance", "health", "lifestyle"],
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        shortcuts: [{ name: "Add expense", short_name: "Add", url: "/?add=1" }],
      },
      workbox: {
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        // API responses are never cached by the service worker: money data must be fresh.
        runtimeCaching: [],
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ],
  server: {
    host: true, // reachable from a phone on the same Wi-Fi
    proxy: { "/api": "http://127.0.0.1:8000" },
  },
  test: { environment: "node" },
});
