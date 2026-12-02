import React, { useState, useEffect, useRef } from "react";
import { formatINR } from "../../utils/currency";
import { purchaseImportService } from "../../services/purchaseImportService";
import InvoicePreviewModal from "../invoice/InvoicePreviewModal";
import { formatWhatsAppInvoice } from "../../utils/pricing";
import { shareWhatsAppMessage } from "../../utils/platformActions";
import { InvoicePDFService } from "../../services/InvoicePDFService";

export default function GlobalSearchModal({
  isOpen,
  onClose,
  invoices = [],
  products = [],
  onSelectProduct,
  onSelectInvoice,
}) {
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState("all"); // 'all' | 'invoices' | 'products'
  const [remoteResults, setRemoteResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 80);
    } else {
      setQuery("");
      setRemoteResults(null);
      setLoading(false);
    }
  }, [isOpen]);

  // Keyboard shortcut listener: ESC to close
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!isOpen) return;
      if (e.key === "Escape") {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Live query search
  useEffect(() => {
    const clean = String(query || "").trim();
    if (!clean) {
      setRemoteResults(null);
      setLoading(false);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await purchaseImportService.searchBI(clean);
        setRemoteResults(res || { bills: [], products: [], logs: [], suppliers: [] });
      } catch (err) {
        console.warn("Global search backend fetch error (fallback to local):", err);
        setRemoteResults({ bills: [], products: [], logs: [], suppliers: [] });
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [query]);

  if (!isOpen) return null;

  const cleanQuery = String(query || "").trim().toLowerCase();

  // 1. Local Invoices Search (includes newly created invoices in current session!)
  const localMatchingInvoices = cleanQuery
    ? (Array.isArray(invoices) ? invoices : []).filter((inv) => {
        if (!inv) return false;
        const custName = String(inv.customerName || "").toLowerCase();
        const custMobile = String(inv.customerMobile || "").toLowerCase();
        const invNum = String(inv.invoiceNumber || "").toLowerCase();
        const invId = String(inv._id || "").toLowerCase();
        const hasItemMatch = (inv.items || []).some((it) => {
          const itName = String(it.name || "").toLowerCase();
          const itSku = String(it.sku || "").toLowerCase();
          return itName.includes(cleanQuery) || itSku.includes(cleanQuery);
        });
        return (
          custName.includes(cleanQuery) ||
          custMobile.includes(cleanQuery) ||
          invNum.includes(cleanQuery) ||
          invId.includes(cleanQuery) ||
          hasItemMatch
        );
      })
    : [];

  // 2. Local Products Search
  const localMatchingProducts = cleanQuery
    ? (Array.isArray(products) ? products : []).filter((p) => {
        if (!p) return false;
        const name = String(p.name || "").toLowerCase();
        const sku = String(p.sku || "").toLowerCase();
        const barcode = String(p.barcode || "").toLowerCase();
        const category = String(p.category || "").toLowerCase();
        return (
          name.includes(cleanQuery) ||
          sku.includes(cleanQuery) ||
          barcode.includes(cleanQuery) ||
          category.includes(cleanQuery)
        );
      })
    : [];

  // Merge remote + local results with deduplication
  const mergedInvoicesMap = new Map();
  localMatchingInvoices.forEach((inv) => {
    if (inv._id) mergedInvoicesMap.set(String(inv._id), inv);
  });
  if (remoteResults?.bills && Array.isArray(remoteResults.bills)) {
    remoteResults.bills.forEach((inv) => {
      if (inv && inv._id && !mergedInvoicesMap.has(String(inv._id))) {
        mergedInvoicesMap.set(String(inv._id), inv);
      }
    });
  }
  const allMatchingInvoices = Array.from(mergedInvoicesMap.values());

  const mergedProductsMap = new Map();
  localMatchingProducts.forEach((p) => {
    if (p._id) mergedProductsMap.set(String(p._id), p);
  });
  if (remoteResults?.products && Array.isArray(remoteResults.products)) {
    remoteResults.products.forEach((p) => {
      if (p && p._id && !mergedProductsMap.has(String(p._id))) {
        mergedProductsMap.set(String(p._id), p);
      }
    });
  }
  const allMatchingProducts = Array.from(mergedProductsMap.values());

  const handleManualSearch = async (e) => {
    e?.preventDefault();
    const clean = String(query || "").trim();
    if (!clean) return;
    setLoading(true);
    try {
      const res = await purchaseImportService.searchBI(clean);
      setRemoteResults(res || { bills: [], products: [], logs: [], suppliers: [] });
    } catch (err) {
      console.warn("Manual search error:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setQuery("");
    setRemoteResults(null);
    inputRef.current?.focus();
  };

  return (
    <>
      <div className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-md flex items-start justify-center p-3 sm:p-6 md:p-10 animate-fade-in overflow-y-auto">
        {/* Backdrop click to close */}
        <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

        {/* Modal Box */}
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Universal Search"
          className="relative z-10 w-full max-w-3xl rounded-3xl border border-[#4d4635]/35 bg-[#121212] shadow-[0_25px_60px_rgba(0,0,0,0.85)] flex flex-col max-h-[88vh] overflow-hidden my-auto"
        >
          {/* Header Bar / Search Input */}
          <div className="p-4 sm:p-5 border-b border-[#4d4635]/20 bg-[#161616]">
            <form onSubmit={handleManualSearch} className="flex items-center gap-3">
              <div className="relative flex-1 flex items-center">
                <span className="material-symbols-outlined absolute left-3.5 text-primary text-xl">
                  search
                </span>
                <input
                  ref={inputRef}
                  id="global-search-input"
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search customer, phone, invoice #, product, or SKU..."
                  className="w-full bg-[#1c1c1c] border border-[#4d4635]/30 focus:border-primary focus:outline-none rounded-2xl pl-11 pr-10 py-3.5 text-sm text-on-surface placeholder:text-secondary font-medium transition-all"
                />
                {query && (
                  <button
                    type="button"
                    onClick={handleClear}
                    className="absolute right-3 text-secondary hover:text-white transition-colors cursor-pointer w-7 h-7 flex items-center justify-center rounded-full hover:bg-white/10"
                    title="Clear query"
                  >
                    <span className="material-symbols-outlined text-base">close</span>
                  </button>
                )}
              </div>

              {/* Explicit Search Button */}
              <button
                type="submit"
                id="global-search-submit-btn"
                className="px-5 py-3.5 bg-primary text-black font-bold text-xs uppercase tracking-wider rounded-2xl hover:bg-[#ffe088] transition-all cursor-pointer flex items-center gap-1.5 shrink-0 shadow-md active:scale-95"
              >
                <span className="material-symbols-outlined text-base">travel_explore</span>
                Search
              </button>

              {/* Close Button */}
              <button
                type="button"
                id="global-search-close-btn"
                onClick={onClose}
                className="w-11 h-11 rounded-2xl bg-white/5 border border-white/10 text-secondary hover:text-white hover:bg-white/10 transition-colors flex items-center justify-center cursor-pointer shrink-0"
                title="Close (Esc)"
              >
                <span className="material-symbols-outlined text-xl">close</span>
              </button>
            </form>

            {/* Filter Tabs */}
            {cleanQuery && (
              <div className="flex gap-2 mt-4 pt-3 border-t border-white/5 overflow-x-auto scrollbar-none">
                <button
                  type="button"
                  onClick={() => setActiveTab("all")}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold tracking-wider uppercase transition-all cursor-pointer ${
                    activeTab === "all"
                      ? "bg-primary text-black"
                      : "bg-[#1c1c1c] text-secondary hover:text-white"
                  }`}
                >
                  All ({allMatchingInvoices.length + allMatchingProducts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("invoices")}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold tracking-wider uppercase transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === "invoices"
                      ? "bg-primary text-black"
                      : "bg-[#1c1c1c] text-secondary hover:text-white"
                  }`}
                >
                  <span className="material-symbols-outlined text-sm">receipt_long</span>
                  Invoices ({allMatchingInvoices.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("products")}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold tracking-wider uppercase transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === "products"
                      ? "bg-primary text-black"
                      : "bg-[#1c1c1c] text-secondary hover:text-white"
                  }`}
                >
                  <span className="material-symbols-outlined text-sm">inventory_2</span>
                  Products ({allMatchingProducts.length})
                </button>
              </div>
            )}
          </div>

          {/* Results Area */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
            {/* Empty Query State */}
            {!cleanQuery && (
              <div className="text-center py-16 space-y-3">
                <div className="w-14 h-14 rounded-full bg-primary/10 text-primary border border-primary/20 flex items-center justify-center mx-auto">
                  <span className="material-symbols-outlined text-2xl">search</span>
                </div>
                <h4 className="text-sm font-bold text-on-surface">Search Malaabis Studio</h4>
                <p className="text-xs text-secondary max-w-sm mx-auto">
                  Search across customer names, phone numbers, invoice numbers, products, and barcodes.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  <span className="text-[10px] bg-white/5 border border-white/10 px-2.5 py-1 rounded-full text-outline">
                    Customer Name
                  </span>
                  <span className="text-[10px] bg-white/5 border border-white/10 px-2.5 py-1 rounded-full text-outline">
                    Phone / Mobile
                  </span>
                  <span className="text-[10px] bg-white/5 border border-white/10 px-2.5 py-1 rounded-full text-outline">
                    Invoice #
                  </span>
                  <span className="text-[10px] bg-white/5 border border-white/10 px-2.5 py-1 rounded-full text-outline">
                    Product SKU
                  </span>
                </div>
              </div>
            )}

            {/* Loading Indicator */}
            {cleanQuery && loading && (
              <div className="flex items-center justify-center py-12 gap-3 text-secondary">
                <span className="material-symbols-outlined text-primary animate-spin">progress_activity</span>
                <span className="text-xs font-medium">Searching store records...</span>
              </div>
            )}

            {/* Invoices Section */}
            {cleanQuery && (activeTab === "all" || activeTab === "invoices") && (
              <div>
                <h4 className="text-[10px] text-outline uppercase font-bold tracking-widest mb-3 flex items-center gap-2">
                  <span className="material-symbols-outlined text-sm text-primary">receipt_long</span>
                  Customer Invoices ({allMatchingInvoices.length})
                </h4>

                {allMatchingInvoices.length === 0 ? (
                  activeTab === "invoices" && (
                    <p className="text-xs text-secondary italic py-4 text-center">No customer invoices match "{query}".</p>
                  )
                ) : (
                  <div className="space-y-2.5">
                    {allMatchingInvoices.map((inv) => (
                      <div
                        key={inv._id || inv.invoiceNumber}
                        onClick={() => setPreviewInvoice(inv)}
                        className="p-3.5 bg-[#181818] border border-[#4d4635]/25 hover:border-primary/50 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all cursor-pointer hover:bg-[#1f1f1f]"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-lg">person</span>
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-on-surface">
                                {inv.customerName || "Walk-in Customer"}
                              </span>
                              <span className="text-[10px] font-mono text-outline px-1.5 py-0.5 rounded bg-white/5 border border-white/10">
                                #{inv.invoiceNumber}
                              </span>
                            </div>
                            <p className="text-[11px] text-secondary mt-0.5 flex flex-wrap gap-2">
                              <span>📞 {inv.customerMobile || "N/A"}</span>
                              <span>•</span>
                              <span>{(inv.items || []).length} items</span>
                              <span>•</span>
                              <span>{new Date(inv.createdAt || inv.savedAt || Date.now()).toLocaleDateString("en-IN")}</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center border-t sm:border-t-0 border-white/5 pt-2 sm:pt-0">
                          <span className="font-bold text-primary text-sm">{formatINR(inv.total)}</span>
                          <span className="text-[10px] text-outline uppercase font-semibold">
                            {inv.paymentMethod || "CASH"}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Products Section */}
            {cleanQuery && (activeTab === "all" || activeTab === "products") && (
              <div>
                <h4 className="text-[10px] text-outline uppercase font-bold tracking-widest mb-3 flex items-center gap-2">
                  <span className="material-symbols-outlined text-sm text-primary">inventory_2</span>
                  Catalog Products ({allMatchingProducts.length})
                </h4>

                {allMatchingProducts.length === 0 ? (
                  activeTab === "products" && (
                    <p className="text-xs text-secondary italic py-4 text-center">No products match "{query}".</p>
                  )
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {allMatchingProducts.map((p) => (
                      <div
                        key={p._id || p.sku}
                        onClick={() => {
                          onSelectProduct?.(p);
                          onClose?.();
                        }}
                        className="p-3 bg-[#181818] border border-[#4d4635]/25 hover:border-primary/50 rounded-2xl flex items-center justify-between gap-3 transition-all cursor-pointer hover:bg-[#1f1f1f]"
                      >
                        <div className="min-w-0">
                          <h5 className="text-xs font-bold text-on-surface truncate">{p.name}</h5>
                          <p className="text-[10px] text-secondary mt-0.5 font-mono">
                            SKU: {p.sku || "N/A"} • Stock: {p.stock ?? 0}
                          </p>
                        </div>
                        <span className="font-bold text-primary text-xs shrink-0">{formatINR(p.price)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* No Results Fallback */}
            {cleanQuery &&
              !loading &&
              allMatchingInvoices.length === 0 &&
              allMatchingProducts.length === 0 && (
                <div className="text-center py-12 space-y-2">
                  <span className="material-symbols-outlined text-4xl text-outline">search_off</span>
                  <h4 className="text-sm font-semibold text-on-surface">No records found</h4>
                  <p className="text-xs text-secondary">
                    No customers, invoices, or products matched "{query}".
                  </p>
                </div>
              )}
          </div>

          {/* Footer Info */}
          <div className="p-3 bg-[#0d0d0d] border-t border-[#4d4635]/20 flex justify-between items-center text-[11px] text-outline px-5">
            <span>Press <kbd className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-[10px]">ESC</kbd> to close</span>
            <span>Malaabis Studio Universal Search</span>
          </div>
        </div>
      </div>

      {/* Invoice Quick Preview Modal */}
      {previewInvoice && (
        <InvoicePreviewModal
          open={Boolean(previewInvoice)}
          invoice={previewInvoice}
          onClose={() => setPreviewInvoice(null)}
          onShareWhatsApp={() => {
            shareWhatsAppMessage({
              mobile: previewInvoice.customerMobile || "",
              text: formatWhatsAppInvoice(previewInvoice),
            });
          }}
          onPrint={async (paperSize = "a5") => {
            try {
              await InvoicePDFService.printInvoice(previewInvoice, paperSize);
            } catch (_) {
              window.print();
            }
          }}
        />
      )}
    </>
  );
}
