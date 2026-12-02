/**
 * Central API base URL resolver for all frontend services.
 *
 * Routing Priority:
 * 1. User manual override stored in localStorage ("malaabis_api_url")
 *    → With native Android validation (rejects invalid loopback/localhost strings).
 *
 * 2. Native Capacitor (Android APK / iOS):
 *    → Uses VITE_API_URL or defaults to Render cloud backend: "https://malaabis-bill.onrender.com"
 *
 * 3. Desktop/browser on localhost:
 *    → Uses http://localhost:5000 directly.
 *
 * 4. Desktop/browser accessed via LAN IP (e.g. http://192.168.0.112:5173):
 *    → Uses http://<that-same-ip>:5000 automatically.
 *
 * 5. Production web / Fallback:
 *    → Uses VITE_API_URL or Render production backend.
 */

import { Capacitor } from "@capacitor/core";

export const DEFAULT_PROD_URL = "https://malaabis-bill.onrender.com";

export function getCustomApiBaseUrl() {
  if (typeof window !== "undefined" && window.localStorage) {
    const custom = window.localStorage.getItem("malaabis_api_url");
    if (custom && typeof custom === "string" && custom.trim().length > 0) {
      const clean = custom.trim().replace(/\/+$/, "");

      // Safety on Native Android: block invalid loopback addresses that point to the phone itself
      if (Capacitor.isNativePlatform()) {
        const isLoopback =
          clean.includes("localhost") ||
          clean.includes("127.0.0.1") ||
          clean.startsWith("capacitor://") ||
          clean.startsWith("file://");

        if (isLoopback) {
          console.warn("[API] Ignoring loopback address on native platform:", clean);
          window.localStorage.removeItem("malaabis_api_url");
          return null;
        }
      }

      return clean;
    }
  }
  return null;
}

export function isCustomApiBaseUrl() {
  return Boolean(getCustomApiBaseUrl());
}

export function setCustomApiBaseUrl(url) {
  if (typeof window !== "undefined" && window.localStorage) {
    if (!url || !url.trim()) {
      window.localStorage.removeItem("malaabis_api_url");
    } else {
      const cleanUrl = url.trim().replace(/\/+$/, "");
      window.localStorage.setItem("malaabis_api_url", cleanUrl);
    }
    API_BASE_URL = getApiBaseUrl();
    window.dispatchEvent(new CustomEvent("malaabis_api_url_changed", { detail: API_BASE_URL }));
  }
}

export function resetApiBaseUrl() {
  setCustomApiBaseUrl(null);
}

export function getApiBaseUrl() {
  // 1. User override from localStorage takes absolute precedence (if valid)
  const custom = getCustomApiBaseUrl();
  if (custom) {
    return custom;
  }

  const prodUrl =
    (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_URL) ||
    (typeof process !== "undefined" && process.env?.VITE_API_URL) ||
    DEFAULT_PROD_URL;

  // 2. Android / iOS native WebView (Capacitor) -> always default to Render production
  if (Capacitor.isNativePlatform()) {
    return prodUrl.replace(/\/+$/, "");
  }

  // 3. Web browser: resolve dynamically from current hostname
  if (typeof window !== "undefined") {
    const hostname = window.location.hostname;
    const isLocalhost = hostname === "localhost" || hostname === "127.0.0.1";
    const isLanIp =
      /^192\.168\./.test(hostname) ||
      /^10\./.test(hostname) ||
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(hostname);

    if (isLocalhost) {
      return "http://localhost:5000";
    }
    if (isLanIp) {
      return `http://${hostname}:5000`;
    }
  }

  return prodUrl.replace(/\/+$/, "");
}

// Exported singleton variable, updated automatically when setCustomApiBaseUrl is called
export let API_BASE_URL = getApiBaseUrl();
