import { getApiBaseUrl } from "./apiConfig";
import { authFetch } from "./authService";

async function requestJson(path) {
  const baseUrl = getApiBaseUrl();
  const response = await authFetch(`${baseUrl}${path}`);
  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(payload?.message || `Request failed with status ${response.status}`);
  }

  return payload;
}

export async function getReportsDashboard(timeframe = "WEEKLY") {

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return requestJson(`/reports/dashboard?timeframe=${encodeURIComponent(timeframe)}&timezone=${encodeURIComponent(tz)}`);
}