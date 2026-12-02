import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  PAGE_WIDTH_MM,
  PAGE_HEIGHT_MM,
  SHEET_PRESETS,
  calculateLabelDimensions,
  expandProductToLabelItems,
  validateLabelItem,
  checkSkuLengthWarning,
  calculateSheetLayout,
} from "./barcodeSheet.js";

describe("Malaabis Studio — Barcode Sheet Geometry & Pagination Tests", () => {
  // Test 1: Geometry formulas
  it("calculates exact label width and height matching required formulas", () => {
    // 3 cols x 8 rows, margin 8mm, gap 2mm
    // labelW = (210 - 16 - 2*2) / 3 = 190 / 3 = 63.33 mm
    // labelH = (297 - 16 - 7*2) / 8 = 267 / 8 = 33.38 mm
    const geom24 = calculateLabelDimensions({ cols: 3, rows: 8, marginX: 8, marginY: 8, gap: 2 });
    assert.equal(geom24.labelWidthMm, 63.33);
    assert.equal(geom24.labelHeightMm, 33.38);
    assert.equal(geom24.labelsPerPage, 24);

    // 4 cols x 10 rows, margin 8mm, gap 2mm
    // labelW = (210 - 16 - 3*2) / 4 = 188 / 4 = 47.00 mm
    // labelH = (297 - 16 - 9*2) / 10 = 263 / 10 = 26.30 mm
    const geom40 = calculateLabelDimensions({ cols: 4, rows: 10, marginX: 8, marginY: 8, gap: 2 });
    assert.equal(geom40.labelWidthMm, 47.00);
    assert.equal(geom40.labelHeightMm, 26.30);
    assert.equal(geom40.labelsPerPage, 40);

    // 2 cols x 6 rows, margin 8mm, gap 2mm
    // labelW = (210 - 16 - 1*2) / 2 = 192 / 2 = 96.00 mm
    // labelH = (297 - 16 - 5*2) / 6 = 271 / 6 = 45.17 mm
    const geom12 = calculateLabelDimensions({ cols: 2, rows: 6, marginX: 8, marginY: 8, gap: 2 });
    assert.equal(geom12.labelWidthMm, 96.00);
    assert.equal(geom12.labelHeightMm, 45.17);
    assert.equal(geom12.labelsPerPage, 12);
  });

  // Test 2: Single label calculation
  it("calculates exactly 1 page for 1 label (24-up preset)", () => {
    const items = [
      { id: "1", name: "Dress A", sku: "ML-1001", copies: 1 },
    ];
    const layout = calculateSheetLayout(items, { presetKey: "24_UP" });

    assert.equal(layout.totalLabels, 1);
    assert.equal(layout.totalPages, 1);
    assert.equal(layout.labelsPerPage, 24);
    assert.equal(layout.pages.length, 1);

    const page1 = layout.pages[0];
    assert.equal(page1.length, 24);
    assert.equal(page1[0].type, "label");
    assert.equal(page1[0].item.sku, "ML-1001");
    // Remaining slots are empty trailing placeholders
    assert.equal(page1[1].type, "empty-trail");
  });

  // Test 3: Exactly one full page (24 labels for 24-up)
  it("calculates exactly 1 page for 24 labels (full page)", () => {
    const items = [
      { id: "1", name: "Dress A", sku: "ML-1001", copies: 24 },
    ];
    const layout = calculateSheetLayout(items, { presetKey: "24_UP" });

    assert.equal(layout.totalLabels, 24);
    assert.equal(layout.totalPages, 1);
    assert.equal(layout.pages.length, 1);
    const page1 = layout.pages[0];
    assert.equal(page1.length, 24);
    assert.ok(page1.every((slot) => slot.type === "label"));
  });

  // Test 4: One more than a full page (25 labels for 24-up) -> 2 pages
  it("calculates 2 pages when total labels is 1 more than full page capacity", () => {
    const items = [
      { id: "1", name: "Dress A", sku: "ML-1001", copies: 25 },
    ];
    const layout = calculateSheetLayout(items, { presetKey: "24_UP" });

    assert.equal(layout.totalLabels, 25);
    assert.equal(layout.totalPages, 2);
    assert.equal(layout.pages.length, 2);

    assert.ok(layout.pages[0].every((slot) => slot.type === "label"));
    assert.equal(layout.pages[1][0].type, "label");
    assert.equal(layout.pages[1][1].type, "empty-trail");
    assert.equal(layout.pages[1].filter((s) => s.type === "label").length, 1);
  });

  // Test 5: Start-from-position offset (reuse partially used sheet)
  it("offsets labels on page 1 according to startRow and startCol", () => {
    // 3 columns x 8 rows. Start at Row 2, Column 3.
    // Offset = (2 - 1) * 3 + (3 - 1) = 3 + 2 = 5 slots.
    const items = [
      { id: "1", name: "Dress A", sku: "ML-1001", copies: 20 },
    ];
    const layout = calculateSheetLayout(items, {
      presetKey: "24_UP",
      startRow: 2,
      startCol: 3,
    });

    assert.equal(layout.totalLabels, 20);
    assert.equal(layout.startOffset, 5);
    assert.equal(layout.totalPages, 2);

    const page1 = layout.pages[0];
    for (let i = 0; i < 5; i++) {
      assert.equal(page1[i].type, "empty-offset");
    }
    for (let i = 5; i < 24; i++) {
      assert.equal(page1[i].type, "label");
    }

    const page2 = layout.pages[1];
    assert.equal(page2[0].type, "label");
    assert.equal(page2[0].item.sku, "ML-1001");
    assert.equal(page2[0].labelNumber, 20);
  });

  // Test 6: Multiple products with different copies
  it("handles multiple products with different copies correctly", () => {
    const items = [
      { id: "1", name: "Dress A", sku: "ML-A", copies: 3 },
      { id: "2", name: "Dress B", sku: "ML-B", copies: 5 },
      { id: "3", name: "Dress C", sku: "ML-C", copies: 2 },
    ];
    const layout = calculateSheetLayout(items, { presetKey: "24_UP" });

    assert.equal(layout.totalLabels, 10);
    assert.equal(layout.totalPages, 1);

    const page1Labels = layout.pages[0].filter((s) => s.type === "label");
    assert.equal(page1Labels.length, 10);
    assert.equal(page1Labels[0].item.sku, "ML-A");
    assert.equal(page1Labels[2].item.sku, "ML-A");
    assert.equal(page1Labels[3].item.sku, "ML-B");
    assert.equal(page1Labels[7].item.sku, "ML-B");
    assert.equal(page1Labels[8].item.sku, "ML-C");
    assert.equal(page1Labels[9].item.sku, "ML-C");
  });

  // Test 7: expandProductToLabelItems with standard product and zero stock
  it("expands standard product with stock > 0 and stock = 0", () => {
    const prod1 = { _id: "p1", name: "Silk Kurti", stock: 4, sku: "ML-123", category: "KURTIS", size: "M" };
    const items1 = expandProductToLabelItems(prod1);
    assert.equal(items1.length, 1);
    assert.equal(items1[0].copies, 4);
    assert.equal(items1[0].isZeroStock, false);

    const prod2 = { _id: "p2", name: "Out of Stock Dress", stock: 0, sku: "ML-OOS", category: "SUITS", size: "L" };
    const items2 = expandProductToLabelItems(prod2);
    assert.equal(items2.length, 1);
    assert.equal(items2[0].copies, 1);
    assert.equal(items2[0].isZeroStock, true);
  });

  // Test 8: expandProductToLabelItems with size variants
  it("expands product variants into distinct label items with their own sizes and stocks", () => {
    const prodWithVariants = {
      _id: "p3",
      name: "Bridal Lehenga",
      category: "BRIDAL",
      sku: "ML-BR",
      variants: [
        { size: "S", stock: 2, sku: "ML-BR-S" },
        { size: "M", stock: 3, sku: "ML-BR-M" },
        { size: "L", stock: 0, sku: "ML-BR-L" },
      ],
    };
    const items = expandProductToLabelItems(prodWithVariants);
    assert.equal(items.length, 3);
    assert.equal(items[0].size, "S");
    assert.equal(items[0].copies, 2);
    assert.equal(items[1].size, "M");
    assert.equal(items[1].copies, 3);
    assert.equal(items[2].size, "L");
    assert.equal(items[2].copies, 1);
    assert.equal(items[2].isZeroStock, true);
  });

  // Test 9: Item validation and warnings
  it("validates presence of SKU or barcode, and checks warning for long SKUs on 40-up", () => {
    assert.equal(validateLabelItem({ sku: "ML-1" }).valid, true);
    assert.equal(validateLabelItem({ barcode: "12345" }).valid, true);
    assert.equal(validateLabelItem({ sku: "", barcode: "" }).valid, false);

    const warnShort = checkSkuLengthWarning("ML-NORMAL", "40_UP");
    assert.equal(warnShort, null);

    const warnLong = checkSkuLengthWarning("ML-VERY-LONG-CUSTOM-SKU-9999", "40_UP");
    assert.ok(typeof warnLong === "string");
  });
});
