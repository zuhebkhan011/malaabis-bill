import { getApiBaseUrl } from "./apiConfig";
import { shareOrSaveFile } from "../utils/platformActions";
import { authFetch } from "./authService";

export const aiOSService = {
  async fetchOSSummary() {
    const baseUrl = getApiBaseUrl();
    const response = await authFetch(`${baseUrl}/ai-assistant/os/summary`);
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.error || "Failed to load dashboard summary.");
    return result;
  },

  async fetchOSCustomers() {
    const baseUrl = getApiBaseUrl();
    const response = await authFetch(`${baseUrl}/ai-assistant/os/customers`);
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.error || "Failed to load customers analysis.");
    return result;
  },

  async fetchOSReorders() {
    const baseUrl = getApiBaseUrl();
    const response = await authFetch(`${baseUrl}/ai-assistant/os/reorders`);
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.error || "Failed to load reorder suggestions.");
    return result;
  },

  async fetchOSHealth() {
    const baseUrl = getApiBaseUrl();
    const response = await authFetch(`${baseUrl}/ai-assistant/os/health`);
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.error || "Failed to load diagnostics.");
    return result;
  },

  async triggerBackupDownload() {
    const baseUrl = getApiBaseUrl();
    const backupUrl = `${baseUrl}/ai-assistant/os/backup`;
    const response = await authFetch(backupUrl);
    if (!response.ok) throw new Error(`Backup download failed (${response.status})`);
    const text = await response.text();
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const base64Data = btoa(binary);
    const fileName = `malaabis-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const blob = new Blob([text], { type: "application/json" });

    await shareOrSaveFile({
      fileName,
      base64Data,
      blob,
      mimeType: "application/json",
      title: "Malaabis Studio Backup",
      text: "Store backup archive (JSON)",
      dialogTitle: "Save or Share Store Backup",
    });
  },

  async restoreBackup(backupData) {
    const baseUrl = getApiBaseUrl();
    const response = await authFetch(`${baseUrl}/ai-assistant/os/restore`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(backupData),
    });

    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.error || "Failed to restore backup.");
    return result;
  }
};

export default aiOSService;
