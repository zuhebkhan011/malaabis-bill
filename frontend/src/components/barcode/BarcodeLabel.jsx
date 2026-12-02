import React, { Component } from "react";
import Barcode from "react-barcode";

const ReactBarcode = Barcode.default || Barcode;

/**
 * Safe Error Boundary to prevent any malformed barcode string from crashing the UI
 */
class BarcodeSafeBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err) {
    console.warn("Barcode rendering error:", err);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center p-1 text-[8px] text-gray-500 font-mono">
          <span>BARCODE ERROR</span>
          <span>{this.props.fallbackText}</span>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Reusable Barcode Label Component for Malaabis Studio.
 * Used for both:
 * 1. Single product barcode preview & print modal (compact={false})
 * 2. Multi-product A4 bulk sticker sheet printing (compact={true})
 *
 * Strict Rules:
 * - ZERO PRICE DISPLAY
 * - Guaranteed containment within cell dimensions (no clipping, no vertical overlap)
 * - Sharp Code-128 barcode bars with standalone monospace SKU text
 * - Responsive font and barcode scaling based on labelHeightMm and labelWidthMm
 */
export default function BarcodeLabel({
  product,
  compact = false,
  showBorder = false,
  className = "",
  style = {},
  showFooter = !compact,
  labelWidthMm = 63.33,
  labelHeightMm = 33.38,
}) {
  if (!product) return null;

  const name = product.name || "Untitled Product";
  const category = (product.category || "").trim();
  const size = (product.size || "").trim();
  const rawSku = (product.sku || product.barcode || "MALAABIS").trim();
  const cleanSku = rawSku || "ML-N/A";

  // Build clean subtitle (e.g. "UNSTITCHED • SIZE: M" or "KURTIS" or "SIZE: L")
  const subtitleParts = [];
  if (category) subtitleParts.push(category.toUpperCase());
  if (size && size !== "Free Size" && size !== "FREE SIZE") {
    subtitleParts.push(`SIZE: ${size.toUpperCase()}`);
  }
  const subtitle = subtitleParts.join(" • ");

  if (compact) {
    // Dynamic sizing calibrated to labelHeightMm
    // For 26mm height (40-up): storeName ~7pt, title ~8pt, subtitle ~6.5pt, barcode ~20px, sku ~7.5pt
    // For 33mm height (24-up): storeName ~7.5pt, title ~9.5pt, subtitle ~7pt, barcode ~28px, sku ~8.5pt
    // For 45mm height (12-up): storeName ~8pt, title ~11pt, subtitle ~8pt, barcode ~38px, sku ~10pt
    const storeNameSize = Math.max(6.5, Math.min(8.5, labelHeightMm * 0.23));
    const titleSize = Math.max(7.5, Math.min(11, labelHeightMm * 0.28));
    const subSize = Math.max(6, Math.min(8, labelHeightMm * 0.21));
    const skuSize = Math.max(7, Math.min(9.5, labelHeightMm * 0.25));
    const barcodeHeightPx = Math.max(18, Math.min(42, Math.round(labelHeightMm * 0.85)));

    return (
      <div
        style={{
          boxSizing: "border-box",
          padding: "1.8mm 2mm",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          alignItems: "center",
          backgroundColor: "#ffffff",
          color: "#000000",
          overflow: "hidden",
          border: showBorder ? "0.2mm dashed #888888" : "none",
          pageBreakInside: "avoid",
          breakInside: "avoid",
          userSelect: "none",
          ...style,
        }}
        className={`barcode-label-compact ${className}`}
      >
        {/* Top Header: Store Branding & Product Details */}
        <div
          style={{
            width: "100%",
            textAlign: "center",
            overflow: "hidden",
            lineHeight: 1.15,
            flexShrink: 0,
          }}
        >
          {/* Store Name - clean tracking without edge clipping */}
          <div
            style={{
              fontSize: `${storeNameSize}pt`,
              fontWeight: "700",
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "#444444",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            Malaabis Studio
          </div>

          {/* Product Name */}
          <div
            style={{
              fontSize: `${titleSize}pt`,
              fontWeight: "700",
              color: "#000000",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              marginTop: "0.5mm",
            }}
            title={name}
          >
            {name}
          </div>

          {/* Category & Variant Size Subtitle */}
          {subtitle ? (
            <div
              style={{
                fontSize: `${subSize}pt`,
                fontWeight: "600",
                letterSpacing: "0.05em",
                textTransform: "uppercase",
                color: "#555555",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                marginTop: "0.3mm",
              }}
            >
              {subtitle}
            </div>
          ) : null}
        </div>

        {/* Center: Pure Code-128 Barcode Bars (Responsive SVG) */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            width: "100%",
            overflow: "hidden",
            margin: "0.5mm 0",
            minHeight: 0,
          }}
        >
          <BarcodeSafeBoundary fallbackText={cleanSku}>
            <div
              style={{
                maxWidth: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
              }}
              className="barcode-svg-wrapper"
            >
              <ReactBarcode
                value={cleanSku}
                format="CODE128"
                height={barcodeHeightPx}
                width={1.15}
                margin={0}
                background="#ffffff"
                lineColor="#000000"
                renderer="svg"
                displayValue={false}
              />
            </div>
          </BarcodeSafeBoundary>
        </div>

        {/* Bottom: Monospace SKU Text - Guaranteed NEVER Clipped */}
        <div
          style={{
            width: "100%",
            textAlign: "center",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
            fontWeight: "700",
            fontSize: `${skuSize}pt`,
            letterSpacing: "0.08em",
            color: "#000000",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            lineHeight: 1,
            flexShrink: 0,
          }}
        >
          {cleanSku}
        </div>
      </div>
    );
  }

  // Single preview modal version (larger padding and font)
  return (
    <div
      style={style}
      className={`barcode-print-area p-6 bg-white barcode-preview-sheet text-black ${
        showBorder ? "border border-gray-300" : ""
      } ${className}`}
    >
      <div className="space-y-1 mb-5">
        <p className="text-[10px] uppercase tracking-[0.15em] text-[#353535] font-bold">Malaabis Studio</p>
        <h4 className="text-xl font-bold leading-tight truncate">{name}</h4>
        {subtitle ? (
          <p className="text-sm font-semibold text-[#555555] uppercase tracking-wider truncate">{subtitle}</p>
        ) : null}
      </div>

      <div className="flex flex-col items-center justify-center p-3 bg-white rounded-lg">
        <BarcodeSafeBoundary fallbackText={cleanSku}>
          <div className="max-w-full flex items-center justify-center overflow-hidden">
            <ReactBarcode
              value={cleanSku}
              format="CODE128"
              height={60}
              width={1.6}
              margin={0}
              background="#ffffff"
              lineColor="#000000"
              renderer="svg"
              displayValue={false}
            />
          </div>
          <div className="text-center font-mono font-bold text-xs tracking-widest text-black mt-2">
            {cleanSku}
          </div>
        </BarcodeSafeBoundary>
      </div>

      {showFooter && (
        <div className="mt-4 flex items-center justify-between text-[10px] uppercase tracking-[0.18em] text-[#555555] font-semibold">
          <span>{cleanSku}</span>
          <span>Ready to print</span>
        </div>
      )}
    </div>
  );
}
