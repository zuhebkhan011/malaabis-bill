import React from "react";
import { executePlatformUpdate } from "../../services/appUpdateService";

export default function AppUpdateModal({
  updateInfo,
  hasActiveBill = false,
  onClose,
}) {
  if (!updateInfo || !updateInfo.updateAvailable) {
    return null;
  }

  const {
    currentVersion,
    latestVersion,
    isMandatory,
    releaseNotes,
    platform,
    downloadUrl,
  } = updateInfo;

  const handleUpdateNow = async () => {
    if (platform === "web" && hasActiveBill) {
      const confirmUpdate = window.confirm(
        "You currently have active items in your billing cart. Updating will refresh the POS terminal. Do you want to proceed now?"
      );
      if (!confirmUpdate) return;
    }
    await executePlatformUpdate(downloadUrl, platform);
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-modal-title"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-gradient-to-b from-[#18181b] to-[#0d0d0f] border border-amber-500/30 shadow-2xl p-6 text-white relative overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Decorative gold ambient glow */}
        <div className="absolute -top-16 -right-16 w-36 h-36 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Icon & Brand badge */}
        <div className="flex items-center justify-between mb-4">
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
            <span className="material-symbols-outlined text-2xl">
              {isMandatory ? "system_update_alt" : "upgrade"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] tracking-widest uppercase font-mono px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-gray-300">
              v{currentVersion} → v{latestVersion}
            </span>
            {isMandatory && (
              <span className="text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-full bg-red-500/20 border border-red-500/40 text-red-400">
                Required
              </span>
            )}
          </div>
        </div>

        {/* Title & Description */}
        <h2 id="update-modal-title" className="text-xl font-serif text-white tracking-wide mb-1">
          {isMandatory ? "Critical Update Required" : "New Update Available"}
        </h2>
        <p className="text-sm text-gray-400 mb-4 leading-relaxed">
          {isMandatory
            ? `Your installed version (v${currentVersion}) is no longer supported. Please update to v${latestVersion} to continue using Malaabis Studio.`
            : `Version ${latestVersion} is available. Would you like to install the latest update for improved performance and new features?`}
        </p>

        {/* Release Notes */}
        {releaseNotes && releaseNotes.length > 0 && (
          <div className="mb-6 p-3.5 rounded-xl bg-black/40 border border-white/10 max-h-36 overflow-y-auto">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-400/90 mb-2">
              What's New in v{latestVersion}:
            </p>
            <ul className="space-y-1.5 text-xs text-gray-300">
              {releaseNotes.map((note, index) => (
                <li key={index} className="flex items-start gap-2">
                  <span className="text-amber-400 text-xs mt-0.5">•</span>
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center gap-3">
          {!isMandatory && (
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 px-4 rounded-xl bg-white/5 hover:bg-white/10 active:bg-white/15 border border-white/10 text-gray-300 text-sm font-medium transition-all cursor-pointer"
            >
              Later
            </button>
          )}
          <button
            type="button"
            onClick={handleUpdateNow}
            className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 active:brightness-95 text-black text-sm font-semibold tracking-wide transition-all shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>{platform === "web" ? "Update & Reload" : platform === "android" ? "Download APK" : "Update Now"}</span>
            <span className="material-symbols-outlined text-base">
              {platform === "web" ? "refresh" : platform === "android" ? "download" : "arrow_forward"}
            </span>
          </button>
        </div>

        {/* Platform Notice */}
        <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between text-[11px] text-gray-500">
          <span>Platform: {platform === "android" ? "Android Package (APK)" : platform === "ios" ? "Apple App Store / IPA" : "Web Application"}</span>
          <span>Malaabis Security Verified</span>
        </div>
      </div>
    </div>
  );
}
