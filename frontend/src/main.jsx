import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Capacitor } from "@capacitor/core";
import { registerSW } from "virtual:pwa-register";
import "./index.css";
import App from "./App.jsx";
import ErrorBoundary from "./components/common/ErrorBoundary.jsx";

// Register PWA Service Worker on web browsers only (Capacitor native uses bundled assets)
if (typeof window !== "undefined" && !Capacitor.isNativePlatform() && "serviceWorker" in navigator) {
  registerSW({
    immediate: true,
    onRegisterError(error) {
      console.warn("[PWA] Service worker registration error:", error);
    },
  });
}

// Global handler for stale dynamic Vite chunks after a new deployment
if (typeof window !== "undefined") {
  window.addEventListener("vite:preloadError", (event) => {
    console.warn("[Vite] Dynamic chunk preload error detected (stale build deployed). Auto-refreshing...", event);
    const reloadKey = "malaabis_chunk_reload_ts";
    const lastReload = parseInt(sessionStorage.getItem(reloadKey) || "0", 10);
    const now = Date.now();
    if (now - lastReload > 15000) {
      sessionStorage.setItem(reloadKey, String(now));
      window.location.reload();
    }
  });
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
