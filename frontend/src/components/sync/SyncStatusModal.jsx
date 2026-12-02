import React, { useState, useEffect, useCallback, useRef } from "react";
import { getApiBaseUrl, getCustomApiBaseUrl, setCustomApiBaseUrl, resetApiBaseUrl } from "../../services/apiConfig";
import { getQueue, retryAllFailedQueueItems, clearFailedQueueItems, deleteQueueItem } from "../../utils/offlineSync";
import { syncOnce } from "../../services/offlineService";

export default function SyncStatusModal({ isOpen, onClose, socketStatus }) {
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());
  const [customInputUrl, setCustomInputUrl] = useState(getCustomApiBaseUrl() || "");
  const [isEditingUrl, setIsEditingUrl] = useState(false);
  const [healthData, setHealthData] = useState(null);
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);
  const [isWakingUp, setIsWakingUp] = useState(false);
  const [queueItems, setQueueItems] = useState([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const abortControllerRef = useRef(null);

  const refreshQueue = useCallback(async () => {
    try {
      const q = await getQueue();
      setQueueItems(Array.isArray(q) ? q : []);
    } catch (err) {
      console.warn("Failed to load queue in SyncStatusModal:", err);
    }
  }, []);

  const checkHealth = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsCheckingHealth(true);
    setIsWakingUp(false);
    setActionMessage("");
    const currentBase = getApiBaseUrl();
    const startTime = Date.now();

    // Render free-tier cold spin up notice after 3.5 seconds
    const wakingUpTimer = setTimeout(() => {
      setIsWakingUp(true);
    }, 3500);

    // Extended timeout (40s) to handle Render free-tier cold starts
    const timeoutId = setTimeout(() => {
      controller.abort();
    }, 40000);

    try {
      let res = null;
      let usedEndpoint = "/api/health";

      // 1. Primary check: /api/health
      try {
        res = await fetch(`${currentBase}/api/health`, { signal: controller.signal });
      } catch (firstErr) {
        if (firstErr.name === "AbortError") throw firstErr;
      }

      // 2. Fallback check: /health if /api/health was 404
      if (!res || res.status === 404) {
        try {
          const fallbackRes = await fetch(`${currentBase}/health`, { signal: controller.signal });
          if (fallbackRes.ok || fallbackRes.status !== 404) {
            res = fallbackRes;
            usedEndpoint = "/health";
          }
        } catch (_) {}
      }

      // 3. Fallback check: root / if both health endpoints were 404
      let rootOk = false;
      if (!res || res.status === 404) {
        try {
          const rootRes = await fetch(`${currentBase}/`, { signal: controller.signal });
          if (rootRes.ok) {
            rootOk = true;
          }
        } catch (_) {}
      }

      clearTimeout(timeoutId);
      clearTimeout(wakingUpTimer);
      const latency = Date.now() - startTime;

      if (res && res.ok) {
        const data = await res.json().catch(() => null);
        const isDbConnected =
          data?.db === "connected" ||
          data?.database?.connected === true ||
          data?.database?.readyState === 1;

        const dbStatus =
          data?.db ||
          data?.database?.status ||
          (isDbConnected ? "connected" : "disconnected");

        const serverTime = data?.time || data?.serverTime || new Date().toISOString();

        setHealthData({
          serverResponded: true,
          reachable: true,
          httpStatus: res.status,
          latency,
          endpointMissing: false,
          dbConnected: isDbConnected,
          dbStatus,
          serverTime,
          error: null,
          usedEndpoint
        });
      } else if (res && res.status === 404 && rootOk) {
        // Server is online and responding, but health endpoint is not present on this deployment
        setHealthData({
          serverResponded: true,
          reachable: true,
          httpStatus: 404,
          latency,
          endpointMissing: true,
          dbConnected: false,
          dbStatus: "unknown (redeploy needed)",
          serverTime: null,
          error: "Backend is running, but /api/health is missing in current Render build. Push latest code to deploy."
        });
      } else if (res) {
        // Server responded with non-200 code
        setHealthData({
          serverResponded: true,
          reachable: true,
          httpStatus: res.status,
          latency,
          endpointMissing: res.status === 404,
          dbConnected: false,
          dbStatus: res.status === 404 ? "unknown" : "error",
          serverTime: null,
          error: res.status === 404
            ? "Health endpoint returned HTTP 404. Backend needs to be redeployed."
            : `Server returned HTTP ${res.status}`
        });
      } else {
        throw new Error("No response received from server");
      }
    } catch (err) {
      clearTimeout(timeoutId);
      clearTimeout(wakingUpTimer);
      const latency = Date.now() - startTime;
      const isTimeout = err.name === "AbortError";

      setHealthData({
        serverResponded: false,
        reachable: false,
        httpStatus: null,
        latency,
        endpointMissing: false,
        dbConnected: false,
        dbStatus: "unreachable",
        serverTime: null,
        error: isTimeout
          ? "Request timed out after 40s. Render server may still be spinning up from sleep."
          : (err.message || "Failed to reach backend")
      });
    } finally {
      setIsCheckingHealth(false);
      setIsWakingUp(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setApiUrl(getApiBaseUrl());
      setCustomInputUrl(getCustomApiBaseUrl() || "");
      refreshQueue();
      checkHealth();
    }
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [isOpen, refreshQueue, checkHealth]);

  if (!isOpen) return null;

  const pendingBills = queueItems.filter((i) => i.status !== "failed");
  const failedBills = queueItems.filter((i) => i.status === "failed");

  const handleSaveCustomUrl = (e) => {
    e.preventDefault();
    if (customInputUrl && customInputUrl.trim()) {
      setCustomApiBaseUrl(customInputUrl.trim());
      setActionMessage("✅ Server URL updated. Testing connection...");
    } else {
      resetApiBaseUrl();
      setActionMessage("🔄 Reset to default server URL.");
    }
    setApiUrl(getApiBaseUrl());
    setIsEditingUrl(false);
    setTimeout(() => {
      checkHealth();
    }, 300);
  };

  const handleResetUrl = () => {
    resetApiBaseUrl();
    setCustomInputUrl("");
    setApiUrl(getApiBaseUrl());
    setIsEditingUrl(false);
    setActionMessage("🔄 Reset to default server URL.");
    setTimeout(() => {
      checkHealth();
    }, 300);
  };

  const handleRetryNow = async () => {
    setIsSyncing(true);
    setActionMessage("🔄 Retrying sync for all queued bills...");
    try {
      await retryAllFailedQueueItems();
      await syncOnce();
      await refreshQueue();
      await checkHealth();
      setActionMessage("✅ Sync cycle completed.");
    } catch (err) {
      setActionMessage(`⚠️ Sync error: ${err.message}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleClearFailed = async () => {
    if (window.confirm("Are you sure you want to dismiss all permanently failed items?")) {
      await clearFailedQueueItems();
      await refreshQueue();
      setActionMessage("Cleared failed queue items.");
    }
  };

  const handleDeleteSingleFailed = async (id) => {
    await deleteQueueItem(id);
    await refreshQueue();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="bg-[#121212] border border-[#4d4635]/30 rounded-3xl w-full max-w-xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-[#4d4635]/20 flex items-center justify-between bg-[#171717]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
              <span className="material-symbols-outlined text-2xl">sync_saved_locally</span>
            </div>
            <div>
              <h2 className="font-headline text-lg sm:text-xl text-on-surface">Sync & Connectivity Status</h2>
              <p className="text-secondary text-xs">Multi-device live synchronization diagnostics</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 text-secondary hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs text-secondary">
          {/* Status Message */}
          {actionMessage && (
            <div className="p-3 rounded-xl bg-primary/10 border border-primary/30 text-primary text-xs font-medium flex items-center justify-between">
              <span>{actionMessage}</span>
              <button onClick={() => setActionMessage("")} className="text-primary hover:underline text-[11px] ml-2">
                ✕
              </button>
            </div>
          )}

          {/* Active Backend URL Card */}
          <div className="p-4 rounded-2xl bg-[#181818] border border-white/5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-wider text-outline font-bold">API Backend Server URL</span>
              <div className="flex items-center gap-2">
                {getCustomApiBaseUrl() ? (
                  <span className="text-[9px] uppercase px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 font-bold">
                    Custom Override
                  </span>
                ) : (
                  <span className="text-[9px] uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold">
                    Default Auto-detect
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setIsEditingUrl(!isEditingUrl)}
                  className="text-primary hover:underline text-[11px] font-semibold cursor-pointer"
                >
                  {isEditingUrl ? "Cancel" : "Change URL"}
                </button>
              </div>
            </div>

            {!isEditingUrl ? (
              <div className="p-2.5 rounded-xl bg-[#0c0c0c] border border-white/5 font-mono text-[11px] text-on-surface break-all flex items-center justify-between">
                <span>{apiUrl}</span>
              </div>
            ) : (
              <form onSubmit={handleSaveCustomUrl} className="space-y-2">
                <input
                  type="text"
                  value={customInputUrl}
                  onChange={(e) => setCustomInputUrl(e.target.value)}
                  placeholder="e.g. http://192.168.0.112:5000 or https://malaabis-bill.onrender.com"
                  className="w-full p-2.5 rounded-xl bg-[#0c0c0c] border border-primary/40 text-on-surface font-mono text-xs focus:outline-none"
                />
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={handleResetUrl}
                    className="px-3 py-1.5 rounded-lg border border-white/10 hover:bg-white/5 text-secondary text-[11px]"
                  >
                    Reset Default
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-primary text-black font-bold text-[11px] hover:bg-[#ffe088]"
                  >
                    Save & Reconnect
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Diagnostic Metrics Grid */}
          <div className="grid grid-cols-2 gap-3">
            {/* Backend Reachable */}
            <div className="p-3.5 rounded-2xl bg-[#181818] border border-white/5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wider text-outline font-bold">Backend API</span>
                <span className="material-symbols-outlined text-base">
                  {isCheckingHealth ? "sync" : healthData?.serverResponded ? "cloud_done" : "cloud_off"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isCheckingHealth
                      ? "bg-amber-400 animate-pulse"
                      : healthData?.serverResponded
                      ? healthData?.endpointMissing
                        ? "bg-amber-400"
                        : "bg-emerald-400"
                      : "bg-red-500"
                  }`}
                />
                <span className="text-xs font-bold text-on-surface">
                  {isCheckingHealth
                    ? isWakingUp
                      ? "Server waking up..."
                      : "Checking..."
                    : healthData?.serverResponded
                    ? healthData?.endpointMissing
                      ? "Reachable (HTTP 404)"
                      : "Reachable"
                    : "Unreachable"}
                </span>
              </div>
              {isCheckingHealth && isWakingUp && (
                <p className="text-[10px] text-amber-400 animate-pulse leading-tight">
                  Free-tier cold spin up takes ~30s...
                </p>
              )}
              {!isCheckingHealth && healthData?.latency !== undefined && (
                <p className="text-[10px] text-outline">
                  {healthData.latency}ms response
                  {healthData.httpStatus ? ` (HTTP ${healthData.httpStatus})` : ""}
                </p>
              )}
              {!isCheckingHealth && healthData?.endpointMissing && (
                <p className="text-[10px] text-amber-400 leading-tight">
                  Health route missing — redeploy needed
                </p>
              )}
            </div>

            {/* Database Connected */}
            <div className="p-3.5 rounded-2xl bg-[#181818] border border-white/5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wider text-outline font-bold">Database (MongoDB)</span>
                <span className="material-symbols-outlined text-base">database</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isCheckingHealth
                      ? "bg-amber-400 animate-pulse"
                      : healthData?.dbConnected
                      ? "bg-emerald-400"
                      : healthData?.endpointMissing
                      ? "bg-amber-400"
                      : "bg-red-500"
                  }`}
                />
                <span className="text-xs font-bold text-on-surface">
                  {isCheckingHealth
                    ? "Checking..."
                    : healthData?.dbConnected
                    ? "Connected"
                    : healthData?.endpointMissing
                    ? "Status Unknown"
                    : healthData?.dbStatus || "Disconnected"}
                </span>
              </div>
              {healthData?.endpointMissing ? (
                <p className="text-[10px] text-outline leading-tight">
                  Deploy backend to verify DB state
                </p>
              ) : healthData?.error && !healthData?.dbConnected ? (
                <p className="text-[10px] text-red-400 truncate" title={healthData.error}>
                  {healthData.error}
                </p>
              ) : healthData?.dbConnected ? (
                <p className="text-[10px] text-emerald-400/80">Atlas cluster online</p>
              ) : null}
            </div>

            {/* Socket.IO Live Sync */}
            <div className="p-3.5 rounded-2xl bg-[#181818] border border-white/5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wider text-outline font-bold">Socket.IO Live</span>
                <span className="material-symbols-outlined text-base">bolt</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    socketStatus === "connected"
                      ? "bg-emerald-400 animate-ping"
                      : socketStatus === "connecting"
                      ? "bg-amber-400 animate-pulse"
                      : "bg-red-500"
                  }`}
                />
                <span className="text-xs font-bold text-on-surface uppercase">
                  {socketStatus || "Disconnected"}
                </span>
              </div>
              <p className="text-[10px] text-outline">
                {socketStatus === "connected" ? "Real-time updates active" : "Reconnecting in background"}
              </p>
            </div>

            {/* Server Time */}
            <div className="p-3.5 rounded-2xl bg-[#181818] border border-white/5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wider text-outline font-bold">Server Clock</span>
                <span className="material-symbols-outlined text-base">schedule</span>
              </div>
              <div className="text-xs font-bold text-on-surface truncate">
                {healthData?.serverTime
                  ? new Date(healthData.serverTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
                  : healthData?.endpointMissing
                  ? "N/A (HTTP 404)"
                  : "N/A"}
              </div>
              <p className="text-[10px] text-outline">
                {healthData?.serverTime ? new Date(healthData.serverTime).toLocaleDateString() : "Offline"}
              </p>
            </div>
          </div>

          {/* Offline Sync Queue Summary */}
          <div className="p-4 rounded-2xl bg-[#181818] border border-white/5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-wider text-outline font-bold">IndexedDB Offline Queue</span>
              <button
                type="button"
                onClick={checkHealth}
                disabled={isCheckingHealth}
                className="text-primary hover:underline text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <span className={`material-symbols-outlined text-sm ${isCheckingHealth ? "animate-spin" : ""}`}>
                  refresh
                </span>
                <span>Refresh Status</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-[#0c0c0c] border border-white/5">
                <div className="text-xl font-bold text-primary">{pendingBills.length}</div>
                <div className="text-[10px] text-secondary uppercase tracking-wider">Pending Sync</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#0c0c0c] border border-white/5">
                <div className={`text-xl font-bold ${failedBills.length > 0 ? "text-red-400" : "text-emerald-400"}`}>
                  {failedBills.length}
                </div>
                <div className="text-[10px] text-secondary uppercase tracking-wider">Failed Bills</div>
              </div>
            </div>

            {/* Failed Items List */}
            {failedBills.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-white/5">
                <div className="flex items-center justify-between text-[11px] text-red-400 font-bold uppercase tracking-wider">
                  <span>Failed Items Details ({failedBills.length})</span>
                  <button
                    onClick={handleClearFailed}
                    className="text-[10px] text-outline hover:text-red-400 cursor-pointer underline"
                  >
                    Clear All Failed
                  </button>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-2 pr-1">
                  {failedBills.map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-xl bg-red-500/5 border border-red-500/20 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between text-on-surface font-semibold">
                        <span>{item.payload?.customerName || item.type}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-outline font-mono">
                            {item.payload?.total ? `₹${item.payload.total}` : ""}
                          </span>
                          <button
                            onClick={() => handleDeleteSingleFailed(item.id)}
                            className="text-outline hover:text-red-400"
                            title="Dismiss this failed item"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                      <p className="text-[11px] text-red-400 font-mono break-all leading-tight">
                        {item.lastError || "Unknown rejection"}
                      </p>
                      <div className="flex items-center justify-between text-[9px] text-outline pt-0.5">
                        <span>Retries: {item.retryCount || 0}</span>
                        <span>{item.lastAttemptAt ? new Date(item.lastAttemptAt).toLocaleTimeString() : ""}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-[#4d4635]/20 bg-[#171717] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={checkHealth}
            disabled={isCheckingHealth}
            className="px-4 py-2.5 rounded-xl border border-white/10 hover:bg-white/5 text-secondary text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <span className={`material-symbols-outlined text-sm ${isCheckingHealth ? "animate-spin" : ""}`}>
              network_check
            </span>
            <span>Test Connection</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRetryNow}
              disabled={isSyncing}
              className="px-5 py-2.5 rounded-xl bg-primary text-black text-xs font-bold uppercase tracking-wider hover:bg-[#ffe088] transition-all flex items-center gap-1.5 cursor-pointer shadow-lg disabled:opacity-50"
            >
              <span className={`material-symbols-outlined text-sm ${isSyncing ? "animate-spin" : ""}`}>
                {isSyncing ? "progress_activity" : "sync"}
              </span>
              <span>{isSyncing ? "Syncing..." : "Retry Now"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
