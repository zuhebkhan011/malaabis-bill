import { useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import BarcodeLabel from "./BarcodeLabel";
import { shareOrSaveFile } from "../../utils/platformActions";

export default function BarcodePrintPreview({ product, onClose }) {
  const isNative = Capacitor.isNativePlatform();
  const labelRef = useRef(null);
  const [isExporting, setIsExporting] = useState(false);

  if (!product) {
    return null;
  }

  const handlePrint = async () => {
    if (!isNative) {
      window.print();
      return;
    }

    if (!labelRef.current || isExporting) return;

    setIsExporting(true);
    try {
      const canvas = await html2canvas(labelRef.current, {
        scale: 3,
        useCORS: true,
        backgroundColor: "#ffffff",
        logging: false,
      });

      const imgData = canvas.toDataURL("image/png");
      const widthMm = 90;
      const heightMm = Math.max(50, Math.round((canvas.height * widthMm) / canvas.width));
      const pdf = new jsPDF({
        orientation: widthMm >= heightMm ? "landscape" : "portrait",
        unit: "mm",
        format: [widthMm, heightMm],
        compress: true,
      });

      pdf.addImage(imgData, "PNG", 0, 0, widthMm, heightMm);
      const safeSku = String(product.sku || product.barcode || "label")
        .replace(/[^a-zA-Z0-9_-]/g, "_");

      await shareOrSaveFile({
        fileName: `Barcode-${safeSku}.pdf`,
        base64Data: pdf.output("datauristring"),
        blob: pdf.output("blob"),
        mimeType: "application/pdf",
        title: `Barcode Label - ${product.name || safeSku}`,
        text: `Malaabis Studio Barcode Label (${product.sku || product.barcode || ""})`,
        dialogTitle: "Print or Share Barcode Label",
      });
    } catch (err) {
      console.error("[BarcodePrintPreview] Native export failed:", err);
      alert(`Failed to prepare barcode label: ${err.message || "Unknown error"}`);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 print:hidden">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-md rounded-[28px] bg-[#121212] border border-[#4d4635]/30 shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="p-6 border-b border-white/10 flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.28em] text-secondary">Printable barcode preview</p>
            <h3 className="text-2xl font-headline text-on-surface mt-2">{product.name}</h3>
            <p className="text-xs text-outline mt-2 uppercase tracking-wider">SKU: {product.sku || "ML-N/A"}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center text-white hover:bg-white/15 transition-colors cursor-pointer"
            aria-label="Close preview"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {/* Printable Barcode Label Area */}
        <div ref={labelRef} className="bg-white">
          <BarcodeLabel
            product={product}
            compact={false}
            showFooter={true}
          />
        </div>

        {/* Modal Actions */}
        <div className="p-4 flex gap-3 bg-[#121212]">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[48px] rounded-xl border border-white/10 text-white uppercase tracking-wider text-xs font-semibold hover:bg-white/5 transition-colors cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handlePrint}
            disabled={isExporting}
            className="flex-1 min-h-[48px] rounded-xl bg-primary text-black uppercase tracking-wider text-xs font-semibold hover:bg-[#ffe088] transition-colors cursor-pointer disabled:opacity-60"
          >
            {isExporting ? "Preparing..." : isNative ? "Print / Share PDF" : "Print label"}
          </button>
        </div>
      </div>
    </div>
  );
}
