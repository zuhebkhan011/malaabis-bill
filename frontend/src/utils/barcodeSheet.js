/**
 * Malaabis Studio - Barcode Sheet & Grid Calculation Utility
 * Pure functions for A4 sticker sheet pagination, layout geometry, and product label item expansion.
 *
 * A4 Page Dimensions: 210mm x 297mm
 * Formulas:
 *   labelW = (210 - 2 * marginX - (cols - 1) * gap) / cols
 *   labelH = (297 - 2 * marginY - (rows - 1) * gap) / rows
 */

export const PAGE_WIDTH_MM = 210;
export const PAGE_HEIGHT_MM = 297;
export const DEFAULT_MARGIN_X_MM = 8;
export const DEFAULT_MARGIN_Y_MM = 8;
export const DEFAULT_GAP_MM = 2;

export const SHEET_PRESETS = {
  "24_UP": {
    id: "24_UP",
    name: "24-up (3 × 8)",
    description: "Standard retail sticker sheet (~63.3 × 33.4 mm)",
    cols: 3,
    rows: 8,
    marginX: DEFAULT_MARGIN_X_MM,
    marginY: DEFAULT_MARGIN_Y_MM,
    gap: DEFAULT_GAP_MM,
  },
  "40_UP": {
    id: "40_UP",
    name: "40-up (4 × 10)",
    description: "Compact sticker sheet (~47.0 × 26.3 mm)",
    cols: 4,
    rows: 10,
    marginX: DEFAULT_MARGIN_X_MM,
    marginY: DEFAULT_MARGIN_Y_MM,
    gap: DEFAULT_GAP_MM,
  },
  "12_UP": {
    id: "12_UP",
    name: "12-up (2 × 6)",
    description: "Large format labels (~96.0 × 45.2 mm)",
    cols: 2,
    rows: 6,
    marginX: DEFAULT_MARGIN_X_MM,
    marginY: DEFAULT_MARGIN_Y_MM,
    gap: DEFAULT_GAP_MM,
  },
  "AUTO_FIT": {
    id: "AUTO_FIT",
    name: "Auto-fit Grid",
    description: "Evenly fills printable A4 area with chosen rows and columns",
    cols: 3,
    rows: 8,
    marginX: DEFAULT_MARGIN_X_MM,
    marginY: DEFAULT_MARGIN_Y_MM,
    gap: DEFAULT_GAP_MM,
  },
  "CUSTOM": {
    id: "CUSTOM",
    name: "Custom Grid",
    description: "User-configurable rows, columns, margins, and gaps",
    cols: 3,
    rows: 8,
    marginX: DEFAULT_MARGIN_X_MM,
    marginY: DEFAULT_MARGIN_Y_MM,
    gap: DEFAULT_GAP_MM,
  },
};

/**
 * Calculates exact label dimensions and printable area from page size, margins, cols, rows, and gap.
 * Formula:
 *   labelW = (210 - 2 * marginX - (cols - 1) * gap) / cols
 *   labelH = (297 - 2 * marginY - (rows - 1) * gap) / rows
 *
 * @param {object} params
 * @param {number} [params.cols=3]
 * @param {number} [params.rows=8]
 * @param {number} [params.marginX=8]
 * @param {number} [params.marginY=8]
 * @param {number} [params.gap=2]
 * @returns {object} Calculated dimensions in mm
 */
export function calculateLabelDimensions({
  cols = 3,
  rows = 8,
  marginX = DEFAULT_MARGIN_X_MM,
  marginY = DEFAULT_MARGIN_Y_MM,
  gap = DEFAULT_GAP_MM,
} = {}) {
  const safeCols = Math.max(1, Math.min(10, Math.round(Number(cols) || 3)));
  const safeRows = Math.max(1, Math.min(20, Math.round(Number(rows) || 8)));
  const safeMarginX = Math.max(0, Math.min(40, Number(marginX) ?? DEFAULT_MARGIN_X_MM));
  const safeMarginY = Math.max(0, Math.min(50, Number(marginY) ?? DEFAULT_MARGIN_Y_MM));
  const safeGap = Math.max(0, Math.min(20, Number(gap) ?? DEFAULT_GAP_MM));

  const printableW = Math.max(10, PAGE_WIDTH_MM - 2 * safeMarginX);
  const printableH = Math.max(10, PAGE_HEIGHT_MM - 2 * safeMarginY);

  const totalGapX = (safeCols - 1) * safeGap;
  const totalGapY = (safeRows - 1) * safeGap;

  const rawLabelW = Math.max(5, (printableW - totalGapX) / safeCols);
  const rawLabelH = Math.max(5, (printableH - totalGapY) / safeRows);

  const labelWidthMm = Number(rawLabelW.toFixed(2));
  const labelHeightMm = Number(rawLabelH.toFixed(2));

  return {
    pageWidthMm: PAGE_WIDTH_MM,
    pageHeightMm: PAGE_HEIGHT_MM,
    cols: safeCols,
    rows: safeRows,
    marginX: safeMarginX,
    marginY: safeMarginY,
    gap: safeGap,
    printableW: Number(printableW.toFixed(2)),
    printableH: Number(printableH.toFixed(2)),
    labelWidthMm,
    labelHeightMm,
    labelsPerPage: safeCols * safeRows,
  };
}

/**
 * Normalizes and extracts label items from a product.
 * Supports size variants (product.variants or product.sizeStock), defaulting to stock count.
 * Stock <= 0 defaults to 1 copy with isZeroStock flag.
 *
 * @param {object} product
 * @returns {Array<object>} array of label items
 */
export function expandProductToLabelItems(product) {
  if (!product || typeof product !== "object") return [];

  const productName = product.name || "Untitled Product";
  const category = (product.category || "").trim();
  const baseSku = (product.sku || product.barcode || "").trim();
  const baseBarcode = (product.barcode || product.sku || "").trim();

  // Case 1: product has explicit variants array
  if (Array.isArray(product.variants) && product.variants.length > 0) {
    return product.variants.map((v, idx) => {
      const vSize = v.size || product.size || "Free Size";
      const vStock = Number(v.stock ?? v.quantity ?? 0);
      const isZero = vStock <= 0;
      const copies = isZero ? 1 : Math.min(Math.max(vStock, 1), 500);
      const vSku = (v.sku || (baseSku ? `${baseSku}-${vSize}` : "")).trim();
      const vBarcode = (v.barcode || vSku || baseBarcode).trim();

      return {
        id: `${product._id || "prod"}_var_${idx}_${vSize}`,
        productId: product._id,
        name: productName,
        category,
        size: vSize,
        sku: vSku,
        barcode: vBarcode,
        stock: vStock,
        copies,
        isZeroStock: isZero,
      };
    });
  }

  // Case 2: product has sizeStock object (e.g. { S: 2, M: 4, L: 0 })
  if (product.sizeStock && typeof product.sizeStock === "object" && Object.keys(product.sizeStock).length > 0) {
    return Object.entries(product.sizeStock).map(([sizeKey, rawQty]) => {
      const vStock = Number(rawQty) || 0;
      const isZero = vStock <= 0;
      const copies = isZero ? 1 : Math.min(Math.max(vStock, 1), 500);
      const vSku = baseSku ? `${baseSku}-${sizeKey}` : "";
      const vBarcode = baseBarcode || vSku;

      return {
        id: `${product._id || "prod"}_size_${sizeKey}`,
        productId: product._id,
        name: productName,
        category,
        size: sizeKey,
        sku: vSku,
        barcode: vBarcode,
        stock: vStock,
        copies,
        isZeroStock: isZero,
      };
    });
  }

  // Case 3: standard product with single size and stock
  const rawStock = Number(product.stock) || 0;
  const isZeroStock = rawStock <= 0;
  const copies = isZeroStock ? 1 : Math.min(Math.max(rawStock, 1), 500);

  return [
    {
      id: String(product._id || baseSku || "prod"),
      productId: product._id,
      name: productName,
      category,
      size: (product.size || "").trim(),
      sku: baseSku,
      barcode: baseBarcode,
      stock: rawStock,
      copies,
      isZeroStock,
    },
  ];
}

/**
 * Validates if an item has a scannable identifier (SKU or barcode).
 * @param {object} item
 * @returns {{ valid: boolean, error?: string }}
 */
export function validateLabelItem(item) {
  if (!item) return { valid: false, error: "Empty item" };
  const hasIdentifier = Boolean((item.sku && item.sku.trim()) || (item.barcode && item.barcode.trim()));
  if (!hasIdentifier) {
    return { valid: false, error: "Missing SKU and Barcode" };
  }
  return { valid: true };
}

/**
 * Checks if the SKU length is too long for the chosen preset.
 * @param {string} sku
 * @param {string} presetKey
 * @returns {string|null} Warning message or null
 */
export function checkSkuLengthWarning(sku, presetKey) {
  const cleanSku = String(sku || "").trim();
  if (presetKey === "40_UP" && cleanSku.length > 18) {
    return `SKU "${cleanSku}" (${cleanSku.length} chars) may be cramped on 40-up labels. Recommend 24-up preset for sharp scanning.`;
  }
  if (cleanSku.length > 28) {
    return `SKU "${cleanSku}" is very long (${cleanSku.length} chars). Recommend 12-up or test-print first.`;
  }
  return null;
}

/**
 * Calculates page layout, dimensions, and slot assignments for A4 sheet printing.
 *
 * @param {Array<object>} items - Array of items with `.copies` property
 * @param {object} options
 * @param {string} [options.presetKey="24_UP"] - Key in SHEET_PRESETS
 * @param {number} [options.cols] - Optional column override
 * @param {number} [options.rows] - Optional row override
 * @param {number} [options.marginX] - Optional marginX in mm
 * @param {number} [options.marginY] - Optional marginY in mm
 * @param {number} [options.gap] - Optional gap in mm
 * @param {number} [options.startRow=1] - 1-based start row on Page 1
 * @param {number} [options.startCol=1] - 1-based start column on Page 1
 * @returns {object} Layout calculation result
 */
export function calculateSheetLayout(items = [], options = {}) {
  const {
    presetKey = "24_UP",
    cols: overrideCols,
    rows: overrideRows,
    marginX: overrideMarginX,
    marginY: overrideMarginY,
    gap: overrideGap,
    startRow = 1,
    startCol = 1,
  } = options;

  const preset = SHEET_PRESETS[presetKey] || SHEET_PRESETS["24_UP"];
  const cols = overrideCols ?? preset.cols;
  const rows = overrideRows ?? preset.rows;
  const marginX = overrideMarginX ?? preset.marginX ?? DEFAULT_MARGIN_X_MM;
  const marginY = overrideMarginY ?? preset.marginY ?? DEFAULT_MARGIN_Y_MM;
  const gap = overrideGap ?? preset.gap ?? DEFAULT_GAP_MM;

  const dimensions = calculateLabelDimensions({ cols, rows, marginX, marginY, gap });
  const labelsPerPage = dimensions.labelsPerPage;

  // Flatten items into single label instances based on copies
  const flatLabels = [];
  items.forEach((item) => {
    const count = Math.max(0, Math.min(Number(item.copies) || 0, 500));
    for (let i = 0; i < count; i++) {
      flatLabels.push({
        ...item,
        copyIndex: i + 1,
        totalCopies: count,
      });
    }
  });

  const totalLabels = flatLabels.length;

  if (totalLabels === 0) {
    return {
      pages: [],
      totalLabels: 0,
      totalPages: 0,
      labelsPerPage,
      dimensions,
      startOffset: 0,
    };
  }

  // Calculate start offset on first page (0-based)
  const validStartRow = Math.max(1, Math.min(dimensions.rows, Number(startRow) || 1));
  const validStartCol = Math.max(1, Math.min(dimensions.cols, Number(startCol) || 1));
  const startOffset = (validStartRow - 1) * dimensions.cols + (validStartCol - 1);

  // Pagination calculation
  const firstPageCapacity = Math.max(0, labelsPerPage - startOffset);
  let totalPages = 1;
  if (totalLabels > firstPageCapacity) {
    const remainingAfterFirst = totalLabels - firstPageCapacity;
    totalPages = 1 + Math.ceil(remainingAfterFirst / labelsPerPage);
  }

  const pages = [];
  let labelCursor = 0;

  for (let p = 0; p < totalPages; p++) {
    const pageSlots = [];
    const isFirstPage = p === 0;
    const pageOffset = isFirstPage ? startOffset : 0;

    // Fill leading empty offset slots on first page
    for (let s = 0; s < pageOffset; s++) {
      pageSlots.push({
        type: "empty-offset",
        slotIndex: s,
        pageIndex: p,
      });
    }

    // Fill printable label slots
    while (pageSlots.length < labelsPerPage && labelCursor < totalLabels) {
      pageSlots.push({
        type: "label",
        slotIndex: pageSlots.length,
        pageIndex: p,
        labelNumber: labelCursor + 1,
        item: flatLabels[labelCursor],
      });
      labelCursor++;
    }

    // Fill trailing empty slots so page grid remains dimensionally intact
    while (pageSlots.length < labelsPerPage) {
      pageSlots.push({
        type: "empty-trail",
        slotIndex: pageSlots.length,
        pageIndex: p,
      });
    }

    pages.push(pageSlots);
  }

  return {
    pages,
    totalLabels,
    totalPages,
    labelsPerPage,
    dimensions,
    startOffset,
  };
}
