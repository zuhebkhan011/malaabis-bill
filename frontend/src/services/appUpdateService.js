import { Capacitor } from "@capacitor/core";
import { getApiBaseUrl } from "./apiConfig.js";
import { compareSemVer, isMandatoryUpdate, isUpdateAvailable } from "../utils/semver.js";
import { openExternalUrl } from "../utils/platformActions.js";
import { authFetch } from "./authService.js";

// Malaabis Studio currently installed client version
export const CURRENT_APP_VERSION = "1.3.0";

const CACHE_KEY = "malaabis_last_update_check";
const CACHE_INFO_KEY = "malaabis_cached_update_info";
const CACHE_DURATION_MS = 15 * 60 * 1000; // 15 minutes debounce

/**
 * Checks for updates from the central update endpoint with static fallback.
 * Completely crash-safe: catches all network, parsing, and execution errors.
 *
 * @param {boolean} forceCheck - If true, bypasses debouncing cache
 * @returns {Promise<{
 *   checked: boolean,
 *   updateAvailable: boolean,
 *   isMandatory: boolean,
 *   currentVersion: string,
 *   latestVersion: string,
 *   minimumSupportedVersion: string,
 *   releaseNotes: string[],
 *   platform: string,
 *   downloadUrl: string,
 *   error: string|null
 * }>}
 */
export async function checkForAppUpdate(forceCheck = false) {
  const platform = (typeof Capacitor !== "undefined" && Capacitor.getPlatform) ? Capacitor.getPlatform() : "web";
  const isNative = typeof Capacitor !== "undefined" && Capacitor.isNativePlatform && Capacitor.isNativePlatform();

  const result = {
    checked: false,
    updateAvailable: false,
    isMandatory: false,
    currentVersion: CURRENT_APP_VERSION,
    latestVersion: CURRENT_APP_VERSION,
    minimumSupportedVersion: "1.0.0",
    releaseNotes: [],
    platform,
    downloadUrl: "",
    error: null,
  };

  try {
    // 1. Debouncing: return cached valid update info if within debounce window
    if (!forceCheck && typeof localStorage !== "undefined") {
      const lastCheckTime = parseInt(localStorage.getItem(CACHE_KEY) || "0", 10);
      const now = Date.now();
      if (now - lastCheckTime < CACHE_DURATION_MS) {
        const cachedStr = localStorage.getItem(CACHE_INFO_KEY);
        if (cachedStr) {
          try {
            const cachedObj = JSON.parse(cachedStr);
            if (cachedObj && typeof cachedObj === "object") {
              return { ...cachedObj, checked: false, fromCache: true };
            }
          } catch {
            // ignore JSON parse error on cache
          }
        }
        return { ...result, checked: false };
      }
    }

    const baseUrl = getApiBaseUrl();
    let data = null;
    let endpointSuccess = false;
    let lastError = null;

    // 2. Fetch from backend update endpoint (/settings/app-update or /version)
    const endpoints = [
      `${baseUrl}/settings/app-update`,
      `${baseUrl}/version`
    ];

    for (const url of endpoints) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 6000); // 6s timeout
        const response = await authFetch(url, {
          method: "GET",
          headers: { "Content-Type": "application/json", "Cache-Control": "no-cache" },
          signal: controller.signal,
        }).finally(() => clearTimeout(timeoutId));

        if (response.ok) {
          data = await response.json();
          endpointSuccess = true;
          break;
        } else {
          lastError = `HTTP ${response.status}`;
        }
      } catch (fetchErr) {
        lastError = fetchErr.message || "Network unreachable";
      }
    }

    // 3. Web-only fallback: check static /version.json if backend was unreachable
    if (!endpointSuccess && !isNative && typeof window !== "undefined") {
      try {
        const vRes = await fetch(`/version.json?t=${Date.now()}`, {
          headers: { "Cache-Control": "no-cache, no-store, must-revalidate" },
        });
        if (vRes.ok) {
          data = await vRes.json();
          endpointSuccess = true;
          lastError = null;
        }
      } catch {
        // static version check also offline
      }
    }

    if (!endpointSuccess || !data) {
      result.error = lastError || "Failed to reach update server";
      return result;
    }

    // Update successful check timestamp
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(CACHE_KEY, String(Date.now()));
    }

    const latestVer = String(data.version || "").trim();
    const minVer = String(data.minimumSupportedVersion || "").trim();

    let targetUrl = data.webUrl || "/";
    if (platform === "android") {
      targetUrl = data.androidUrl || "/download/apk";
    } else if (platform === "ios") {
      targetUrl = data.iosUrl || "https://github.com/zuhebkhan011/malaabis-bill/releases/latest";
    }

    // Resolve relative URL against baseUrl for native downloads
    if (targetUrl.startsWith("/")) {
      targetUrl = `${baseUrl}${targetUrl}`;
    }

    const updateAvailable = isUpdateAvailable(CURRENT_APP_VERSION, latestVer);
    const isMandatory = updateAvailable && isMandatoryUpdate(CURRENT_APP_VERSION, minVer, data.updateRequired);

    const updateResult = {
      checked: true,
      updateAvailable,
      isMandatory,
      currentVersion: CURRENT_APP_VERSION,
      latestVersion: latestVer || CURRENT_APP_VERSION,
      minimumSupportedVersion: minVer || "1.0.0",
      releaseNotes: Array.isArray(data.releaseNotes) ? data.releaseNotes : [],
      platform,
      downloadUrl: targetUrl,
      error: null,
    };

    if (typeof localStorage !== "undefined") {
      localStorage.setItem(CACHE_INFO_KEY, JSON.stringify(updateResult));
    }

    return updateResult;
  } catch (err) {
    // Network failure, offline, or DNS error: fail completely gracefully without crashing
    console.warn("[AppUpdate] Safe check failed (offline or server unreachable):", err.message);
    result.error = err.message || "Failed to reach update server";
    return result;
  }
}

/**
 * Executes a clean web application update without losing offline queues or active bills.
 * Protects against infinite reload loops and busts browser chunk cache.
 */
export async function applyWebUpdate({ onBeforeReload } = {}) {
  // Allow caller to verify active cart or ask cashier confirmation
  if (onBeforeReload && typeof onBeforeReload === "function") {
    const shouldProceed = await onBeforeReload();
    if (shouldProceed === false) {
      console.log("[AppUpdate] Web update deferred by user or active transaction.");
      return false;
    }
  }

  // Prevent endless reload loop: track reload attempts in sessionStorage (10s threshold)
  const RELOAD_TRACK_KEY = "malaabis_web_update_reload";
  if (typeof sessionStorage !== "undefined") {
    const lastAttempt = parseInt(sessionStorage.getItem(RELOAD_TRACK_KEY) || "0", 10);
    const now = Date.now();
    if (now - lastAttempt < 10000) {
      console.warn("[AppUpdate] Reload already attempted within 10s. Halting to prevent loop.");
      return false;
    }
    sessionStorage.setItem(RELOAD_TRACK_KEY, String(now));
  }

  // Clear debounce cache so fresh version evaluates upon reload
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem(CACHE_KEY);
    localStorage.removeItem(CACHE_INFO_KEY);
  }

  // Notify Service Worker if active
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const reg of registrations) {
        if (reg.waiting) {
          reg.waiting.postMessage({ type: "SKIP_WAITING" });
        }
        await reg.update().catch(() => {});
      }
    } catch (e) {
      console.warn("[AppUpdate] Service Worker update skipped:", e);
    }
  }

  // Perform safe cache-busting navigation (preserving IndexedDB & vital localStorage)
  if (typeof window !== "undefined") {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("v", String(Date.now()));
      window.location.replace(url.toString());
    } catch {
      window.location.reload();
    }
  }
  return true;
}

/**
 * Executes platform-safe update navigation.
 * Distinguishes web asset activation from native Android APK and iOS IPA package distribution.
 */
export async function executePlatformUpdate(downloadUrl, platform, options = {}) {
  try {
    if (platform === "web") {
      await applyWebUpdate(options);
    } else if (platform === "ios") {
      // Official App Store / TestFlight / GitHub Releases link via @capacitor/browser
      const url = downloadUrl || "https://github.com/zuhebkhan011/malaabis-bill/releases/latest";
      await openExternalUrl(url);
    } else if (platform === "android") {
      // Android browser download or Google Play link
      const url = downloadUrl || `${getApiBaseUrl()}/download/apk`;
      await openExternalUrl(url);
    } else {
      // Default to web update
      await applyWebUpdate(options);
    }
  } catch (err) {
    console.error("[AppUpdate] Unable to execute update:", err);
    if (platform === "web") {
      window.location.reload();
    } else if (downloadUrl) {
      window.location.href = downloadUrl;
    }
  }
}
