import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

/**
 * Opens an external URL safely across Web, iOS WKWebView, and Android WebView.
 * Uses @capacitor/browser on native platforms so WKWebView does not block target="_blank" or "_system".
 *
 * @param {string} url
 */
export async function openExternalUrl(url) {
  if (!url) return;

  if (Capacitor.isNativePlatform()) {
    try {
      await Browser.open({ url });
      return;
    } catch (err) {
      console.warn("[Platform] Browser.open failed, falling back:", err);
      const win = window.open(url, "_blank", "noopener,noreferrer");
      if (!win) {
        window.location.href = url;
      }
      return;
    }
  }

  window.open(url, "_blank", "noopener,noreferrer");
}

/**
 * Normalizes a phone number and opens WhatsApp via wa.me using a platform-safe browser handoff.
 *
 * @param {object} options
 * @param {string} [options.mobile]
 * @param {string} [options.text]
 */
export async function shareWhatsAppMessage({ mobile = "", text = "" } = {}) {
  const digitsOnly = String(mobile || "").replace(/\D/g, "");
  const normalizedWhatsAppNumber =
    digitsOnly.startsWith("91") && digitsOnly.length === 12
      ? digitsOnly
      : digitsOnly.startsWith("0") && digitsOnly.length === 11
      ? `91${digitsOnly.slice(1)}`
      : digitsOnly;

  const query = text ? `?text=${encodeURIComponent(text)}` : "";
  const waUrl = normalizedWhatsAppNumber
    ? `https://wa.me/${normalizedWhatsAppNumber}${query}`
    : `https://wa.me/${query}`;

  await openExternalUrl(waUrl);
}

/**
 * Checks whether a Share/Browser error represents user cancellation rather than a real failure.
 */
function isShareCancelledError(err) {
  if (!err) return false;
  const name = String(err.name || "").toLowerCase();
  const msg = String(err.message || "").toLowerCase();
  return name === "aborterror" || msg.includes("cancel") || msg.includes("abort");
}

/**
 * Writes a generated file to cache and invokes the native iOS/Android Share Sheet,
 * or triggers a standard browser file download on web.
 *
 * @param {object} options
 * @param {string} options.fileName
 * @param {string} [options.base64Data] - Raw base64 or data URI
 * @param {Blob} [options.blob] - Optional Blob for web download / Web Share fallback
 * @param {string} [options.mimeType]
 * @param {string} [options.title]
 * @param {string} [options.text]
 * @param {string} [options.dialogTitle]
 * @returns {Promise<string>} Native file URI or web fileName
 */
export async function shareOrSaveFile({
  fileName,
  base64Data,
  blob,
  mimeType = "application/pdf",
  title = "Share File",
  text = "",
  dialogTitle = "Share or Save",
}) {
  if (Capacitor.isNativePlatform()) {
    const cleanBase64 = String(base64Data || "").includes(",")
      ? String(base64Data).split(",")[1]
      : String(base64Data || "");

    const writeResult = await Filesystem.writeFile({
      path: fileName,
      data: cleanBase64,
      directory: Directory.Cache,
    });

    try {
      await Share.share({
        title,
        text,
        url: writeResult.uri,
        dialogTitle,
      });
    } catch (shareErr) {
      if (isShareCancelledError(shareErr)) {
        return writeResult.uri;
      }

      if (typeof navigator !== "undefined" && navigator.share) {
        try {
          if (blob) {
            const file = new File([blob], fileName, { type: mimeType });
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
              await navigator.share({ title, text, files: [file] });
              return writeResult.uri;
            }
          }
          await navigator.share({ title, text, url: writeResult.uri });
        } catch (webShareErr) {
          if (!isShareCancelledError(webShareErr)) {
            console.warn("[Platform] Native share fallback failed:", webShareErr);
          }
        }
      } else {
        console.warn("[Platform] Native share failed:", shareErr);
      }
    }

    return writeResult.uri;
  }

  let downloadBlob = blob;
  if (!downloadBlob && base64Data) {
    const cleanBase64 = String(base64Data).includes(",")
      ? String(base64Data).split(",")[1]
      : String(base64Data);
    const byteChars = atob(cleanBase64);
    const byteNums = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      byteNums[i] = byteChars.charCodeAt(i);
    }
    downloadBlob = new Blob([new Uint8Array(byteNums)], { type: mimeType });
  }

  if (!downloadBlob) {
    throw new Error("No file data provided for download.");
  }

  const blobUrl = window.URL.createObjectURL(downloadBlob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();

  setTimeout(() => {
    if (document.body.contains(link)) {
      document.body.removeChild(link);
    }
    window.URL.revokeObjectURL(blobUrl);
  }, 1000);

  return fileName;
}
