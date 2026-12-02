import {
  putProducts,
  getAllProducts,
  clearCatalogStorage,
  enqueue,
  getQueue,
  deleteQueueItem,
  updateQueueItem,
  retryAllFailedQueueItems,
  clearFailedQueueItems,
  putInvoice,
  getAllInvoices,
  deleteInvoice,
  putProductImage,
  getProductImage,
  getAllProductImages,
  deleteProductImage,
  updateQueuedBill
} from "../utils/offlineSync";
import { getApiBaseUrl } from "./apiConfig";
import { authFetch } from "./authService";

const CHECK_ONLINE = () => typeof navigator !== "undefined" && navigator.onLine;

async function cacheProducts(products) {
  try {
    await putProducts(products || []);
  } catch (e) {
    console.warn("Failed to cache products", e);
  }
}

async function clearCatalogCache() {
  try {
    await clearCatalogStorage();
  } catch (e) {
    console.warn("Failed to clear catalog cache", e);
  }
}

async function loadCachedProducts() {
  try {
    return await getAllProducts();
  } catch (e) {
    console.warn("Failed to load cached products", e);
    return [];
  }
}

// ─── Invoice Local Storage ────────────────────────────────────────────────────

/**
 * Save an invoice to local device storage (IndexedDB).
 * Called after every successful or offline bill creation.
 */
async function saveInvoiceLocally(invoice) {
  try {
    if (!invoice || !invoice._id) return;
    await putInvoice(invoice);
  } catch (e) {
    console.warn("Failed to save invoice locally", e);
  }
}

/**
 * Load all locally saved invoices from device storage.
 */
async function loadSavedInvoices() {
  try {
    return await getAllInvoices();
  } catch (e) {
    console.warn("Failed to load saved invoices", e);
    return [];
  }
}

/**
 * Delete a saved invoice from device storage.
 */
async function removeSavedInvoice(id) {
  try {
    await deleteInvoice(id);
  } catch (e) {
    console.warn("Failed to delete saved invoice", e);
  }
}

// ─── Bill Queue ───────────────────────────────────────────────────────────────

// Enqueue a bill for later sync
async function queueBill(billPayload, errorReason = null) {
  const clientId = billPayload.clientId || `client-${Date.now()}-${Math.random().toString(36).slice(2,6)}`;
  const payload = { ...billPayload, clientId };
  const item = {
    type: "bill",
    payload,
    lastError: errorReason ? String(errorReason) : null,
    status: errorReason ? "failed" : "pending"
  };
  return enqueue(item);
}

async function queueBillUpdate(id, payload) {
  return enqueue({ type: "bill_update", payload: { id, payload } });
}

async function queueBillDelete(id) {
  return enqueue({ type: "bill_delete", payload: { id } });
}

async function queueProductUpdate(product) {
  return enqueue({ type: "product_update", payload: product });
}

async function queueProductDelete(product) {
  return enqueue({ type: "product_delete", payload: product });
}

async function queueProductCreate(product) {
  return enqueue({ type: "product_create", payload: product });
}

async function syncOnce(onProgress) {
  if (!CHECK_ONLINE()) return { ok: false, reason: "offline" };
  const baseUrl = getApiBaseUrl();
  const q = await getQueue();

  let hasErrors = false;
  const sortedQueue = q.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

  for (const entry of sortedQueue) {
    // If an item has failed and reached 5 retries, skip it during routine auto-sync
    // It can still be retried explicitly via "Retry now" in the Sync Status panel
    if (entry.status === "failed" && (entry.retryCount || 0) >= 5) {
      continue;
    }

    try {
      onProgress?.({ id: entry.id, status: "syncing", entry });

      if (entry.type === "bill") {
        const response = await authFetch(`${baseUrl}/bills/checkout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(entry.payload)
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => null);
          const errMsg = errData?.message || `HTTP ${response.status}: Failed to sync bill to server`;
          console.error(`[Sync Failure] Bill ID: ${entry.id} (${entry.payload?.customerName || 'No Name'}) - ${errMsg}`);

          const nextRetries = (entry.retryCount || 0) + 1;
          await updateQueueItem(entry.id, {
            retryCount: nextRetries,
            status: "failed",
            lastError: errMsg,
            lastAttemptAt: Date.now()
          });

          onProgress?.({ id: entry.id, status: "failed", error: errMsg });
          hasErrors = true;
          // Continue to next entry - DO NOT BLOCK THE REST OF THE QUEUE!
          continue;
        }

        const savedBill = await response.json().catch(() => null);
        if (savedBill && savedBill._id) {
          try {
            await putInvoice(savedBill);
            await deleteInvoice(entry.id);
            if (entry.payload?.clientId) {
              await deleteInvoice(entry.payload.clientId);
            }
          } catch (localErr) {
            console.warn("Failed to update synced invoice in local store:", localErr);
          }

          try {
            const { InvoicePDFService } = await import("./InvoicePDFService");
            const { uploadBillPDF } = await import("./billingApi");
            const pdfBase64 = await InvoicePDFService.generatePDFBase64(savedBill);
            await uploadBillPDF(savedBill._id, pdfBase64);
            console.log(`Auto PDF uploaded successfully for synced invoice #${savedBill.invoiceNumber}`);
          } catch (pdfErr) {
            console.warn("Auto PDF generation/upload failed for synced bill:", pdfErr);
          }
        }
      } else if (entry.type === "product_update") {
        const p = entry.payload;
        const res = await authFetch(`${baseUrl}/products/${p._id || p.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(p)
        });
        if (!res.ok) {
          throw new Error(`Product update rejected (${res.status})`);
        }
      } else if (entry.type === "product_create") {
        const p = entry.payload;
        const res = await authFetch(`${baseUrl}/products`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(p)
        });
        if (!res.ok) {
          throw new Error(`Product create rejected (${res.status})`);
        }
      } else if (entry.type === "product_delete") {
        const p = entry.payload;
        const res = await authFetch(`${baseUrl}/products/${p._id || p.id}`, { method: "DELETE" });
        if (!res.ok && res.status !== 404) {
          throw new Error(`Product delete rejected (${res.status})`);
        }
      } else if (entry.type === "bill_update") {
        const { id, payload } = entry.payload;
        const res = await authFetch(`${baseUrl}/bills/${id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, user: "admin" })
        });
        if (!res.ok) {
          throw new Error(`Bill update rejected (${res.status})`);
        }
      } else if (entry.type === "bill_delete") {
        const { id } = entry.payload;
        const res = await authFetch(`${baseUrl}/bills/${id}`, { method: "DELETE" });
        if (!res.ok && res.status !== 404) {
          throw new Error(`Bill delete rejected (${res.status})`);
        }
      }

      // Successfully synced: remove from queue and notify
      await deleteQueueItem(entry.id);
      onProgress?.({ id: entry.id, status: "done" });
    } catch (err) {
      console.error(`[Sync Network Error] Item ${entry.id}:`, err.message || err);
      const nextRetries = (entry.retryCount || 0) + 1;
      await updateQueueItem(entry.id, {
        retryCount: nextRetries,
        status: nextRetries >= 5 ? "failed" : "pending",
        lastError: err.message || "Network exception",
        lastAttemptAt: Date.now()
      });
      onProgress?.({ id: entry.id, status: "failed", error: err.message || String(err) });
      hasErrors = true;

      // If entirely offline, stop further network attempts
      if (!CHECK_ONLINE()) {
        return { ok: false, reason: "offline", entry };
      }
      // Otherwise continue to next item to avoid head-of-line blocking
    }
  }

  return { ok: !hasErrors };
}

export {
  cacheProducts,
  clearCatalogCache,
  loadCachedProducts,
  queueBill,
  queueBillUpdate,
  queueBillDelete,
  queueProductCreate,
  queueProductUpdate,
  queueProductDelete,
  syncOnce,
  saveInvoiceLocally,
  loadSavedInvoices,
  removeSavedInvoice,
  putProductImage,
  getProductImage,
  getAllProductImages,
  deleteProductImage,
  updateQueuedBill,
  getQueue,
  deleteQueueItem,
  updateQueueItem,
  retryAllFailedQueueItems,
  clearFailedQueueItems
};
