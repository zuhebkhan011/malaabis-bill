import React, { useState, useMemo, useRef } from "react";
import { Capacitor } from "@capacitor/core";
import BarcodeLabel from "./BarcodeLabel";
import {
  SHEET_PRESETS,
  DEFAULT_MARGIN_X_MM,
  DEFAULT_MARGIN_Y_MM,
  DEFAULT_GAP_MM,
  expandProductToLabelItems,
  validateLabelItem,
  checkSkuLengthWarning,
  calculateSheetLayout,
} from "../../utils/barcodeSheet";
import { BarcodePDFService } from "../../services/BarcodePDFService";
import { BarcodePrintService } from "../../services/BarcodePrintService";

export default function BarcodeSheetModal({ products = [], onClose, onPrintSuccess }) {
  const isNative = Capacitor.isNativePlatform();

  // 1. Expand products into label items & detect missing barcodes/SKUs
  const { initialItems, skippedProducts } = useMemo(() => {
    const valid = [];
    const skipped = [];

    products.forEach((prod) => {
      const items = expandProductToLabelItems(prod);
      items.forEach((item) => {
        const validation = validateLabelItem(item);
        if (validation.valid) {
          valid.push(item);
        } else {
          skipped.push({
            name: item.name,
            reason: validation.error || "Missing SKU or barcode",
          });
        }
      });
    });

    return { initialItems: valid, skippedProducts: skipped };
  }, [products]);

  // 2. Local state for copies per item, presets, geometry options
  const [items, setItems] = useState(initialItems);
  const [presetKey, setPresetKey] = useState("24_UP");

  // Geometry configuration (defaults: 8mm safe margins, 2mm gap)
  const [cols, setCols] = useState(3);
  const [rows, setRows] = useState(8);
  const [marginX, setMarginX] = useState(DEFAULT_MARGIN_X_MM);
  const [marginY, setMarginY] = useState(DEFAULT_MARGIN_Y_MM);
  const [gap, setGap] = useState(DEFAULT_GAP_MM);

  // Partial sheet reuse start position
  const [startRow, setStartRow] = useState(1);
  const [startCol, setStartCol] = useState(1);

  // Cutting borders toggle (off by default for sticker sheets, on for plain paper)
  const [showBorder, setShowBorder] = useState(false);
  const [activePreviewPage, setActivePreviewPage] = useState(0);

  // PDF generation progress state
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfProgress, setPdfProgress] = useState(null);

  // Hidden print container ref for capturing DOM elements for PDF and iframe print
  const printContainerRef = useRef(null);

  // When preset changes, synchronize cols, rows, margins, and gaps
  const handleSelectPreset = (key) => {
    setPresetKey(key);
    const p = SHEET_PRESETS[key] || SHEET_PRESETS["24_UP"];
    setCols(p.cols);
    setRows(p.rows);
    setMarginX(p.marginX ?? DEFAULT_MARGIN_X_MM);
    setMarginY(p.marginY ?? DEFAULT_MARGIN_Y_MM);
    setGap(p.gap ?? DEFAULT_GAP_MM);
    setStartRow(1);
    setStartCol(1);
  };

  // 3. Compute dynamic layout using pure utility
  const sheetLayout = useMemo(() => {
    return calculateSheetLayout(items, {
      presetKey,
      cols,
      rows,
      marginX,
      marginY,
      gap,
      startRow,
      startCol,
    });
  }, [items, presetKey, cols, rows, marginX, marginY, gap, startRow, startCol]);

  const { dimensions } = sheetLayout;

  // 4. SKU length warnings for the chosen preset
  const skuWarnings = useMemo(() => {
    const warnings = [];
    items.forEach((it) => {
      const warn = checkSkuLengthWarning(it.sku, presetKey);
      if (warn && !warnings.includes(warn)) {
        warnings.push(warn);
      }
    });
    return warnings;
  }, [items, presetKey]);

  // Handlers for modifying copies
  const handleUpdateCopies = (id, newCopies) => {
    const val = Math.max(0, Math.min(500, Number(newCopies) || 0));
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, copies: val } : item))
    );
  };

  const handleRemoveItem = (id) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSetAllToOne = () => {
    setItems((prev) => prev.map((item) => ({ ...item, copies: 1 })));
  };

  const handleResetToStock = () => {
    setItems((prev) =>
      prev.map((item) => ({
        ...item,
        copies: item.isZeroStock ? 1 : Math.max(1, item.stock),
      }))
    );
  };

  // Page navigation
  const totalPages = sheetLayout.totalPages || 0;
  const currentPageIndex = Math.min(
    Math.max(0, activePreviewPage),
    Math.max(0, totalPages - 1)
  );

  // Trigger dedicated isolated iframe print
  const handlePrint = () => {
    if (sheetLayout.totalLabels === 0) return;
    if (!printContainerRef.current) return;

    BarcodePrintService.printFromElement(printContainerRef.current, {
      onComplete: () => {
        if (onPrintSuccess) onPrintSuccess();
      },
    });
  };

  // Trigger high-definition PDF download / share
  const handleDownloadPdf = async () => {
    if (sheetLayout.totalLabels === 0) return;
    if (!printContainerRef.current) return;

    try {
      setIsGeneratingPdf(true);
      setPdfProgress({ current: 0, total: totalPages, status: "Preparing PDF generator..." });

      const pageNodes = Array.from(
        printContainerRef.current.querySelectorAll(".sheet-page")
      );

      if (pageNodes.length === 0) {
        throw new Error("No page elements available to capture.");
      }

      await BarcodePDFService.generateAndSave(pageNodes, {
        fileName: `Malaabis-Barcodes-${sheetLayout.totalLabels}labels-${new Date().toISOString().slice(0, 10)}.pdf`,
        onProgress: (prog) => setPdfProgress(prog),
      });

      if (onPrintSuccess) onPrintSuccess();
    } catch (err) {
      console.error("Barcode PDF generation failed:", err);
      alert(`Failed to generate PDF: ${err.message}`);
    } finally {
      setIsGeneratingPdf(false);
      setPdfProgress(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 print:hidden">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      {/* Modal Dialog Root */}
      <div className="relative z-10 w-full max-w-5xl h-[92vh] max-h-[900px] rounded-[24px] sm:rounded-[28px] bg-[#121212] border border-[#4d4635]/30 shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Top Bar */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between gap-4 shrink-0 bg-[#161616]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-center text-primary">
              <span className="material-symbols-outlined text-2xl">print</span>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-lg sm:text-xl font-headline text-on-surface">
                  Bulk Barcode Sheet Printing (A4)
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-primary/15 text-primary border border-primary/30">
                  {sheetLayout.totalLabels} Labels • {totalPages} {totalPages === 1 ? "Page" : "Pages"}
                </span>
                <span className="text-[11px] text-outline">
                  ({dimensions.labelWidthMm} × {dimensions.labelHeightMm} mm per label)
                </span>
              </div>
              <p className="text-xs text-outline mt-0.5">
                Exact A4 sticker sheet layout (210 × 297 mm) with zero clipping, isolated print iframe, and zero price display
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center text-white hover:bg-white/15 transition-colors cursor-pointer shrink-0"
            aria-label="Close dialog"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {/* Warning Banners */}
        <div className="shrink-0 px-4 sm:px-6 pt-3 space-y-2">
          {skippedProducts.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-2.5">
              <span className="material-symbols-outlined text-base shrink-0 mt-0.5">warning</span>
              <div>
                <span className="font-semibold">Skipped {skippedProducts.length} product(s) missing SKU/barcode:</span>{" "}
                {skippedProducts.map((p) => p.name).join(", ")}
              </div>
            </div>
          )}

          {skuWarnings.length > 0 && (
            <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-300 text-xs flex items-start gap-2.5">
              <span className="material-symbols-outlined text-base shrink-0 mt-0.5">info</span>
              <div>
                {skuWarnings.map((w, idx) => (
                  <div key={idx}>{w}</div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Main Content (2-Column Split: Config Left, Sheet Preview Right) */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 sm:p-6 overflow-hidden min-h-0">
          {/* LEFT COLUMN: Configuration & Items List (5 cols) */}
          <div className="lg:col-span-5 flex flex-col gap-3.5 overflow-y-auto pr-1">
            {/* 1. Sheet Preset Selector */}
            <div className="bg-[#181818] p-3.5 rounded-2xl border border-white/5 space-y-2.5">
              <label className="text-xs font-bold text-outline uppercase tracking-wider block">
                Label Sheet Preset (A4)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {Object.values(SHEET_PRESETS).filter((p) => p.id !== "CUSTOM" && p.id !== "AUTO_FIT").map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectPreset(p.id)}
                    className={`p-2 rounded-xl text-left border transition-all cursor-pointer flex flex-col justify-between ${
                      presetKey === p.id
                        ? "bg-primary/10 border-primary text-primary"
                        : "bg-black/30 border-white/5 text-secondary hover:border-white/20"
                    }`}
                  >
                    <span className="text-xs font-bold">{p.name}</span>
                    <span className="text-[10px] text-outline mt-0.5">{p.cols * p.rows} labels</span>
                  </button>
                ))}
              </div>

              {/* Advanced / Auto-fit / Custom Controls */}
              <div className="pt-2 border-t border-white/5 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="text-[10px] text-outline uppercase">Columns</label>
                  <input
                    type="number"
                    min="1"
                    max="6"
                    value={cols}
                    onChange={(e) => {
                      setCols(Math.max(1, Math.min(6, Number(e.target.value) || 1)));
                      setPresetKey("CUSTOM");
                    }}
                    className="w-full bg-[#202020] border border-white/10 rounded-lg p-1.5 text-white mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-outline uppercase">Rows</label>
                  <input
                    type="number"
                    min="1"
                    max="15"
                    value={rows}
                    onChange={(e) => {
                      setRows(Math.max(1, Math.min(15, Number(e.target.value) || 1)));
                      setPresetKey("CUSTOM");
                    }}
                    className="w-full bg-[#202020] border border-white/10 rounded-lg p-1.5 text-white mt-0.5"
                  />
                </div>
              </div>

              {/* Margins & Gap settings */}
              <div className="grid grid-cols-3 gap-2 text-xs pt-1">
                <div>
                  <label className="text-[10px] text-outline uppercase">Margin X (mm)</label>
                  <input
                    type="number"
                    min="0"
                    max="30"
                    value={marginX}
                    onChange={(e) => {
                      setMarginX(Math.max(0, Number(e.target.value) || 0));
                      setPresetKey("CUSTOM");
                    }}
                    className="w-full bg-[#202020] border border-white/10 rounded-lg p-1.5 text-white mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-outline uppercase">Margin Y (mm)</label>
                  <input
                    type="number"
                    min="0"
                    max="30"
                    value={marginY}
                    onChange={(e) => {
                      setMarginY(Math.max(0, Number(e.target.value) || 0));
                      setPresetKey("CUSTOM");
                    }}
                    className="w-full bg-[#202020] border border-white/10 rounded-lg p-1.5 text-white mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-outline uppercase">Gap (mm)</label>
                  <input
                    type="number"
                    min="0"
                    max="10"
                    value={gap}
                    onChange={(e) => {
                      setGap(Math.max(0, Number(e.target.value) || 0));
                      setPresetKey("CUSTOM");
                    }}
                    className="w-full bg-[#202020] border border-white/10 rounded-lg p-1.5 text-white mt-0.5"
                  />
                </div>
              </div>
            </div>

            {/* 2. Sheet Start Position & Cutting Borders */}
            <div className="bg-[#181818] p-3.5 rounded-2xl border border-white/5 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-outline uppercase tracking-wider">
                  Reuse Partial Sheet
                </label>
                <span className="text-[10px] text-secondary">
                  Start at slot {sheetLayout.startOffset + 1}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="text-[10px] text-outline uppercase">Start Row (1-{dimensions.rows})</label>
                  <input
                    type="number"
                    min="1"
                    max={dimensions.rows}
                    value={startRow}
                    onChange={(e) => setStartRow(Math.max(1, Math.min(dimensions.rows, Number(e.target.value) || 1)))}
                    className="w-full bg-[#202020] border border-white/10 rounded-lg p-1.5 text-white mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-outline uppercase">Start Col (1-{dimensions.cols})</label>
                  <input
                    type="number"
                    min="1"
                    max={dimensions.cols}
                    value={startCol}
                    onChange={(e) => setStartCol(Math.max(1, Math.min(dimensions.cols, Number(e.target.value) || 1)))}
                    className="w-full bg-[#202020] border border-white/10 rounded-lg p-1.5 text-white mt-0.5"
                  />
                </div>
              </div>

              {/* Cutting Borders Toggle */}
              <label className="flex items-center gap-2.5 pt-1 text-xs text-on-surface cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showBorder}
                  onChange={(e) => setShowBorder(e.target.checked)}
                  className="w-4 h-4 rounded text-primary focus:ring-primary/40 bg-surface-container border-[#4d4635] cursor-pointer"
                />
                <span>Show cutting borders (0.2mm dashed, for plain paper)</span>
              </label>
            </div>

            {/* 3. Selected Items & Copies Stepper List */}
            <div className="bg-[#181818] p-3.5 rounded-2xl border border-white/5 flex-1 flex flex-col overflow-hidden min-h-[220px]">
              <div className="flex items-center justify-between pb-2 border-b border-white/5 mb-2">
                <span className="text-xs font-bold text-outline uppercase tracking-wider">
                  Products ({items.length})
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSetAllToOne}
                    className="text-[10px] text-secondary hover:text-primary font-bold uppercase tracking-wider px-2 py-1 rounded bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    All = 1
                  </button>
                  <button
                    type="button"
                    onClick={handleResetToStock}
                    className="text-[10px] text-secondary hover:text-primary font-bold uppercase tracking-wider px-2 py-1 rounded bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    Reset to Stock
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {items.length === 0 ? (
                  <div className="py-8 text-center text-secondary text-xs">
                    No products selected for printing.
                  </div>
                ) : (
                  items.map((it) => (
                    <div
                      key={it.id}
                      className="p-2.5 rounded-xl bg-black/40 border border-white/5 flex items-center justify-between gap-3"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h5 className="text-xs font-bold text-on-surface truncate max-w-[170px]" title={it.name}>
                            {it.name}
                          </h5>
                          {it.size && it.size !== "Free Size" && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-primary/10 text-primary border border-primary/20 font-bold uppercase">
                              {it.size}
                            </span>
                          )}
                          {it.isZeroStock && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-semibold">
                              Stock 0 (Default: 1)
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-outline mt-0.5">
                          <span>SKU: {it.sku || "N/A"}</span>
                          <span>•</span>
                          <span>Stock: {it.stock}</span>
                        </div>
                      </div>

                      {/* Copies Stepper */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleUpdateCopies(it.id, it.copies - 1)}
                          className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 text-white flex items-center justify-center font-bold text-sm cursor-pointer"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min="0"
                          max="500"
                          value={it.copies}
                          onChange={(e) => handleUpdateCopies(it.id, e.target.value)}
                          className="w-12 h-7 bg-[#202020] border border-white/10 rounded-lg text-center text-xs font-bold text-white focus:border-primary focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateCopies(it.id, it.copies + 1)}
                          className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 text-white flex items-center justify-center font-bold text-sm cursor-pointer"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(it.id)}
                          className="w-7 h-7 rounded-lg text-outline hover:text-error hover:bg-error/10 flex items-center justify-center cursor-pointer transition-colors ml-1"
                          title="Remove from sheet"
                        >
                          <span className="material-symbols-outlined text-sm">close</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Interactive A4 Sheet Live Preview (7 cols) */}
          <div className="lg:col-span-7 bg-[#161616] rounded-2xl border border-white/5 p-4 flex flex-col overflow-hidden">
            {/* Sheet Preview Navigation Header */}
            <div className="flex items-center justify-between pb-3 border-b border-white/10 shrink-0">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-base">pageview</span>
                <span className="text-xs font-bold text-on-surface uppercase tracking-wider">
                  A4 Page Preview
                </span>
              </div>

              {totalPages > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentPageIndex <= 0}
                    onClick={() => setActivePreviewPage((prev) => Math.max(0, prev - 1))}
                    className="p-1 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed text-white cursor-pointer"
                    title="Previous page"
                  >
                    <span className="material-symbols-outlined text-sm">chevron_left</span>
                  </button>
                  <span className="text-xs font-bold text-outline">
                    Page {currentPageIndex + 1} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={currentPageIndex >= totalPages - 1}
                    onClick={() => setActivePreviewPage((prev) => Math.min(totalPages - 1, prev + 1))}
                    className="p-1 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed text-white cursor-pointer"
                    title="Next page"
                  >
                    <span className="material-symbols-outlined text-sm">chevron_right</span>
                  </button>
                </div>
              )}
            </div>

            {/* Visual A4 Sheet Container */}
            <div className="flex-1 overflow-auto flex items-center justify-center p-3 bg-black/40 rounded-xl mt-3 min-h-0">
              {totalPages === 0 ? (
                <div className="text-center text-secondary text-xs">
                  All copies are set to 0. Add at least 1 copy to preview and print.
                </div>
              ) : (
                <div
                  className="bg-white shadow-2xl relative transition-transform duration-200"
                  style={{
                    width: "360px",
                    height: "509px", // 360 * (297 / 210) = 509px for true A4 aspect ratio (1 : 1.414)
                    display: "grid",
                    gridTemplateColumns: `repeat(${dimensions.cols}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${dimensions.rows}, minmax(0, 1fr))`,
                    gap: "2px",
                    padding: `${(dimensions.marginY / 297) * 509}px ${(dimensions.marginX / 210) * 360}px`,
                    boxSizing: "border-box",
                    overflow: "hidden",
                  }}
                >
                  {sheetLayout.pages[currentPageIndex]?.map((slot, sIdx) => {
                    if (slot.type === "empty-offset") {
                      return (
                        <div
                          key={`slot_empty_offset_${sIdx}`}
                          className="border border-dashed border-gray-300 bg-gray-50 flex items-center justify-center text-[7px] text-gray-400 font-bold uppercase select-none rounded-[2px]"
                        >
                          Slot #{sIdx + 1} Blank
                        </div>
                      );
                    }
                    if (slot.type === "empty-trail") {
                      return (
                        <div
                          key={`slot_empty_trail_${sIdx}`}
                          className="border border-dotted border-gray-200 bg-white/50 flex items-center justify-center text-[7px] text-gray-300 select-none rounded-[2px]"
                        />
                      );
                    }
                    // Printable label slot
                    return (
                      <div
                        key={`slot_label_${sIdx}_${slot.item.sku}_${slot.labelNumber}`}
                        className="w-full h-full overflow-hidden"
                      >
                        <BarcodeLabel
                          product={slot.item}
                          compact={true}
                          showBorder={showBorder}
                          labelWidthMm={dimensions.labelWidthMm}
                          labelHeightMm={dimensions.labelHeightMm}
                          className="w-full h-full"
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Modal Footer Controls */}
        <div className="p-4 sm:p-5 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0 bg-[#161616]">
          <div className="text-xs text-outline flex items-center gap-1.5 self-start sm:self-auto">
            <span className="material-symbols-outlined text-sm text-primary">verified</span>
            <span>Prints via dedicated isolated iframe on A4 (210 × 297 mm) with zero header/footer.</span>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl border border-white/10 text-white text-xs font-bold uppercase tracking-wider hover:bg-white/5 transition-colors cursor-pointer"
            >
              Close
            </button>

            {/* Download PDF button (supports browser and native Capacitor Android) */}
            <button
              type="button"
              disabled={sheetLayout.totalLabels === 0 || isGeneratingPdf}
              onClick={handleDownloadPdf}
              className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl border border-primary/40 bg-primary/10 text-primary text-xs font-bold uppercase tracking-wider hover:bg-primary/20 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer shadow-[0_0_15px_rgba(212,175,55,0.1)]"
            >
              {isGeneratingPdf ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  <span>{pdfProgress?.status || "Generating PDF..."}</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-base">picture_as_pdf</span>
                  <span>{isNative ? "Share / Save PDF" : "Download PDF"}</span>
                </>
              )}
            </button>

            {/* Direct Window.Print button (on desktop browsers) */}
            {!isNative && (
              <button
                type="button"
                disabled={sheetLayout.totalLabels === 0 || isGeneratingPdf}
                onClick={handlePrint}
                className="flex-1 sm:flex-initial px-6 py-2.5 rounded-xl bg-primary text-black text-xs font-bold uppercase tracking-wider hover:bg-[#ffe088] disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer shadow-[0_0_20px_rgba(212,175,55,0.2)]"
              >
                <span className="material-symbols-outlined text-base">print</span>
                <span>Print Labels</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 
        OFFSCREEN PRINT & PDF CAPTURE CONTAINER
        Used by:
        1. BarcodePrintService (isolated iframe print)
        2. High-res html2canvas capture for vector-like jsPDF output
      */}
      <div
        ref={printContainerRef}
        id="malaabis-barcode-sheet-print-root"
        style={{
          position: "fixed",
          left: "-9999px",
          top: 0,
          width: "210mm",
          backgroundColor: "#ffffff",
          zIndex: -99999,
          margin: 0,
          padding: 0,
          pointerEvents: "none",
        }}
      >
        {sheetLayout.pages.map((pageSlots, pIdx) => (
          <div
            key={`print_page_${pIdx}`}
            className="sheet-page"
            style={{
              width: "210mm",
              height: "297mm",
              maxHeight: "297mm",
              boxSizing: "border-box",
              paddingTop: `${dimensions.marginY}mm`,
              paddingBottom: `${dimensions.marginY}mm`,
              paddingLeft: `${dimensions.marginX}mm`,
              paddingRight: `${dimensions.marginX}mm`,
              display: "grid",
              gridTemplateColumns: `repeat(${dimensions.cols}, ${dimensions.labelWidthMm}mm)`,
              gridTemplateRows: `repeat(${dimensions.rows}, ${dimensions.labelHeightMm}mm)`,
              columnGap: `${dimensions.gap}mm`,
              rowGap: `${dimensions.gap}mm`,
              backgroundColor: "#ffffff",
              pageBreakAfter: pIdx < sheetLayout.totalPages - 1 ? "always" : "auto",
              breakAfter: pIdx < sheetLayout.totalPages - 1 ? "page" : "auto",
              pageBreakInside: "avoid",
              breakInside: "avoid",
              overflow: "hidden",
            }}
          >
            {pageSlots.map((slot, sIdx) => {
              if (slot.type === "empty-offset" || slot.type === "empty-trail") {
                return (
                  <div
                    key={`print_empty_${pIdx}_${sIdx}`}
                    style={{
                      width: `${dimensions.labelWidthMm}mm`,
                      height: `${dimensions.labelHeightMm}mm`,
                      boxSizing: "border-box",
                    }}
                  />
                );
              }
              return (
                <div
                  key={`print_label_${pIdx}_${sIdx}_${slot.item.sku}_${slot.labelNumber}`}
                  style={{
                    width: `${dimensions.labelWidthMm}mm`,
                    height: `${dimensions.labelHeightMm}mm`,
                    overflow: "hidden",
                    boxSizing: "border-box",
                    pageBreakInside: "avoid",
                    breakInside: "avoid",
                  }}
                >
                  <BarcodeLabel
                    product={slot.item}
                    compact={true}
                    showBorder={showBorder}
                    labelWidthMm={dimensions.labelWidthMm}
                    labelHeightMm={dimensions.labelHeightMm}
                    className="w-full h-full"
                  />
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
