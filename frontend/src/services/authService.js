import { getApiBaseUrl } from "./apiConfig";

const TOKEN_STORAGE_KEY = "malaabis_auth_token";
const USER_STORAGE_KEY = "malaabis_auth_user";

export function getAuthToken() {
  if (typeof window === "undefined" || !window.localStorage) return null;
  const token = window.localStorage.getItem(TOKEN_STORAGE_KEY);
  return token && token.trim() ? token.trim() : null;
}

export function getStoredUser() {
  if (typeof window === "undefined" || !window.localStorage) return null;
  const raw = window.localStorage.getItem(USER_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function saveAuthSession(token, user) {
  if (typeof window === "undefined" || !window.localStorage) return;
  if (token) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  }
  if (user) {
    window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  }
}

export function clearAuthSession() {
  if (typeof window === "undefined" || !window.localStorage) return;
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  window.localStorage.removeItem(USER_STORAGE_KEY);
}

export function isJwtExpired(token) {
  if (!token || typeof token !== "string") return true;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return true;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const payload = JSON.parse(atob(padded));
    if (!payload || typeof payload.exp !== "number") return false;
    return Date.now() >= payload.exp * 1000;
  } catch {
    return true;
  }
}

export function notifyUnauthorized() {
  clearAuthSession();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("malaabis_auth_unauthorized"));
  }
}

export function getAuthHeaders(extraHeaders = {}) {
  const token = getAuthToken();
  return {
    ...extraHeaders,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

/**
 * Authenticated fetch wrapper that attaches JWT Bearer token + httpOnly cookies
 * and automatically triggers logout/login redirect on HTTP 401.
 */
export async function authFetch(url, options = {}) {
  const { headers = {}, skipAuthRedirect = false, ...rest } = options;
  const response = await fetch(url, {
    credentials: "include",
    headers: getAuthHeaders(headers),
    ...rest,
  });

  if (response.status === 401 && !skipAuthRedirect) {
    notifyUnauthorized();
  }

  return response;
}

export async function loginRequest(username, password) {
  const baseUrl = getApiBaseUrl();
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = data?.message || data?.error || `Login failed (${response.status})`;
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  if (!data?.token || !data?.user) {
    throw new Error("Invalid authentication response from server.");
  }

  saveAuthSession(data.token, data.user);
  return data;
}

export async function verifySessionWithBackend(timeoutMs = 5000) {
  const baseUrl = getApiBaseUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await authFetch(`${baseUrl}/api/auth/me`, {
      method: "GET",
      signal: controller.signal,
      skipAuthRedirect: true,
    });
    clearTimeout(timer);

    if (response.status === 401) {
      clearAuthSession();
      return { authenticated: false, user: null, reason: "unauthorized" };
    }
    if (!response.ok) {
      return { authenticated: false, user: null, reason: "server_error" };
    }

    const data = await response.json().catch(() => null);
    if (data?.user) {
      const existingToken = getAuthToken();
      if (existingToken) {
        saveAuthSession(existingToken, data.user);
      }
      return { authenticated: true, user: data.user, reason: "verified" };
    }
    return { authenticated: false, user: null, reason: "invalid_payload" };
  } catch (err) {
    clearTimeout(timer);
    return { authenticated: false, user: null, reason: "network_error", error: err };
  }
}

export async function logoutRequest() {
  const baseUrl = getApiBaseUrl();
  try {
    await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      credentials: "include",
      headers: getAuthHeaders(),
    });
  } catch {
    // Best-effort server cookie clear even if offline
  } finally {
    clearAuthSession();
  }
}
