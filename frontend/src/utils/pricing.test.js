import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateItemPricing,
  calculateBillPricing,
  formatDiscountLabel,
  formatWhatsAppInvoice,
  validateItemPriceAndDiscount,
  getMaxAllowedDiscount,
} from "./pricing.js";

describe("Malaabis Studio — Pricing Engine & Discount Flow Tests", () => {
  // Edge Case 1: Discount must not exceed price (capped at MRP)
  it("caps flat discount so it cannot exceed MRP (no negative prices)", () => {
    const item = {
      name: "Designer Kurta",
      mrp: 2500,
      discountType: "flat",
      discountValue: 3000, // exceeds 2500
      quantity: 1,
    };
    const res = calculateItemPricing(item);
    assert.equal(res.mrp, 2500);
    assert.equal(res.unitDiscount, 2500);
    assert.equal(res.finalUnitPrice, 0);
    assert.equal(res.lineTotal, 0);
    assert.equal(res.totalDiscount, 2500);
  });

  // Edge Case 2: Percent must stay within 0-100
  it("clamps percent discount strictly within 0-100%", () => {
    // Over 100%
    const over100 = calculateItemPricing({
      name: "Silk Dupatta",
      mrp: 1000,
      discountType: "percent",
      discountValue: 150, // exceeds 100%
      quantity: 1,
    });
    assert.equal(over100.discountValue, 100);
    assert.equal(over100.unitDiscount, 1000);
    assert.equal(over100.finalUnitPrice, 0);

    // Negative percent
    const negative = calculateItemPricing({
      name: "Silk Dupatta",
      mrp: 1000,
      discountType: "percent",
      discountValue: -25,
      quantity: 1,
    });
    assert.equal(negative.discountValue, 0);
    assert.equal(negative.unitDiscount, 0);
    assert.equal(negative.finalUnitPrice, 1000);
  });

  // Edge Case 3: Quantity > 1 with item-level discount
  it("calculates quantity > 1 with item-level discount correctly", () => {
    const item = {
      name: "Cotton Suit",
      mrp: 2500,
      discountType: "flat",
      discountValue: 500,
      quantity: 3,
    };
    const res = calculateItemPricing(item);
    assert.equal(res.mrp, 2500);
    assert.equal(res.unitDiscount, 500);
    assert.equal(res.finalUnitPrice, 2000);
    assert.equal(res.totalMrp, 7500); // 2500 * 3
    assert.equal(res.totalDiscount, 1500); // 500 * 3
    assert.equal(res.lineTotal, 6000); // 2000 * 3
  });

  // Edge Case 4: Multiple items with different discount types
  it("handles multiple items with different discounts (flat and percent)", () => {
    const items = [
      {
        name: "Item 1",
        mrp: 2500,
        discountType: "flat",
        discountValue: 500,
        quantity: 1,
      }, // MRP: 2500, Disc: 500, Total: 2000
      {
        name: "Item 2",
        mrp: 1000,
        discountType: "percent",
        discountValue: 10,
        quantity: 2,
      }, // MRP: 2000, Disc: 200, Total: 1800
    ];
    const totals = calculateBillPricing(items, "none", 0, "");
    assert.equal(totals.mrpTotal, 4500);
    assert.equal(totals.totalItemDiscount, 700);
    assert.equal(totals.subtotal, 3800);
    assert.equal(totals.billDiscountAmount, 0);
    assert.equal(totals.grandTotal, 3800);
  });

  // Edge Case 5: Item discount + Bill discount together
  it("combines item-level discounts with bill-level promo/discount correctly", () => {
    const items = [
      {
        name: "Dress A",
        mrp: 2500,
        discountType: "flat",
        discountValue: 500,
        quantity: 1,
      }, // 2000
    ];
    const flatBill = calculateBillPricing(items, "flat", 200, "");
    assert.equal(flatBill.mrpTotal, 2500);
    assert.equal(flatBill.totalItemDiscount, 500);
    assert.equal(flatBill.subtotal, 2000);
    assert.equal(flatBill.billDiscountAmount, 200);
    assert.equal(flatBill.grandTotal, 1800);

    const pctBill = calculateBillPricing(items, "percent", 10, "");
    assert.equal(pctBill.billDiscountAmount, 200);
    assert.equal(pctBill.grandTotal, 1800);
  });

  // Edge Case 6: Backward compatibility for old saved bills with missing discount fields
  it("provides backward compatibility for legacy bills without breaking", () => {
    const legacyItem = {
      name: "Vintage Anarkali",
      price: 1500, // old field, no mrp, no discount fields
      quantity: 2,
    };
    const res = calculateItemPricing(legacyItem);
    assert.equal(res.mrp, 1500);
    assert.equal(res.discountType, "none");
    assert.equal(res.unitDiscount, 0);
    assert.equal(res.finalUnitPrice, 1500);
    assert.equal(res.lineTotal, 3000);
    assert.equal(res.totalMrp, 3000);
  });

  // Edge Case 7: Discount label formatting
  it("formats discount labels according to expected invoice specifications", () => {
    assert.equal(formatDiscountLabel(null), "—");
    assert.equal(formatDiscountLabel({ unitDiscount: 0 }), "—");
    assert.equal(
      formatDiscountLabel({ discountType: "flat", unitDiscount: 500 }),
      "-₹500"
    );
    assert.equal(
      formatDiscountLabel({
        discountType: "percent",
        discountValue: 10,
        unitDiscount: 250,
      }),
      "-10% (₹250)"
    );
  });

  // Edge Case 8: WhatsApp Invoice text generator formatting
  it("formats WhatsApp invoice message with complete item discount breakdown", () => {
    const invoice = {
      invoiceNumber: "MS-TEST-001",
      customerName: "Zaid Khan",
      items: [
        {
          name: "Embroidered Suit",
          mrp: 2500,
          discountType: "flat",
          discountValue: 500,
          unitDiscount: 500,
          quantity: 1,
        },
      ],
      discountType: "none",
      discountValue: 0,
      paymentMethod: "CASH",
    };
    const text = formatWhatsAppInvoice(invoice);
    assert.ok(text.includes("MS-TEST-001"), "must include invoice number");
    assert.ok(text.includes("Zaid Khan"), "must include customer name");
    assert.ok(text.includes("MRP Total: ₹2,500"), "must include MRP Total");
    assert.ok(text.includes("Item Discount: -₹500"), "must include Item Discount");
    assert.ok(text.includes("GRAND TOTAL: ₹2,000"), "must include GRAND TOTAL");
  });

  // ------------------------------------------------------------------------
  // NEW SCANNED PRODUCT MODAL VALIDATION TESTS (Requirement 6)
  // ------------------------------------------------------------------------

  // Case 9: Price equal to cost
  it("validates price equal to cost: valid when no discount, max discount is 0", () => {
    const validNoDiscount = validateItemPriceAndDiscount({
      mrp: 500,
      cost: 500,
      discountType: "none",
      discountValue: 0,
    });
    assert.equal(validNoDiscount.isValid, true);
    assert.equal(validNoDiscount.maxAllowedDiscount, 0);
    assert.equal(validNoDiscount.maxPercentDiscount, 0);

    // If discount is added when price equals cost, it must be rejected
    const invalidWithDiscount = validateItemPriceAndDiscount({
      mrp: 500,
      cost: 500,
      discountType: "flat",
      discountValue: 50,
    });
    assert.equal(invalidWithDiscount.isValid, false);
    assert.ok(
      invalidWithDiscount.discountError.includes("below cost"),
      "must reject discount when price equals cost"
    );
  });

  // Case 10: Price below cost
  it("validates price below cost: rejected with clear inline error", () => {
    const res = validateItemPriceAndDiscount({
      mrp: 450,
      cost: 500,
      discountType: "none",
      discountValue: 0,
    });
    assert.equal(res.isValid, false);
    assert.ok(
      res.priceError.includes("Cannot be below cost"),
      "must show inline error cannot be below cost"
    );
  });

  // Case 11: Price above cost with flat discount
  it("validates price above cost with flat discount: valid when final >= cost", () => {
    const res = validateItemPriceAndDiscount({
      mrp: 1000,
      cost: 500,
      discountType: "flat",
      discountValue: 200,
    });
    assert.equal(res.isValid, true);
    assert.equal(res.priceError, null);
    assert.equal(res.discountError, null);
    assert.equal(res.maxAllowedDiscount, 500);

    const pricing = calculateItemPricing({
      mrp: 1000,
      cost: 500,
      discountType: "flat",
      discountValue: 200,
      quantity: 1,
    });
    assert.equal(pricing.finalUnitPrice, 800);
    assert.equal(pricing.unitDiscount, 200);
    assert.equal(pricing.lineTotal, 800);
  });

  // Case 12: Price above cost with % discount
  it("validates price above cost with % discount: valid when final >= cost", () => {
    const res = validateItemPriceAndDiscount({
      mrp: 1000,
      cost: 500,
      discountType: "percent",
      discountValue: 20, // ₹200 discount, final 800
    });
    assert.equal(res.isValid, true);
    assert.equal(res.priceError, null);
    assert.equal(res.discountError, null);

    const pricing = calculateItemPricing({
      mrp: 1000,
      cost: 500,
      discountType: "percent",
      discountValue: 20,
      quantity: 1,
    });
    assert.equal(pricing.finalUnitPrice, 800);
    assert.equal(pricing.unitDiscount, 200);
  });

  // Case 13: Discount that exactly hits cost
  it("validates discount that exactly hits cost: valid boundary case", () => {
    const res = validateItemPriceAndDiscount({
      mrp: 1000,
      cost: 500,
      discountType: "flat",
      discountValue: 500, // final = 500 = cost
    });
    assert.equal(res.isValid, true);
    assert.equal(res.priceError, null);
    assert.equal(res.discountError, null);

    const pricing = calculateItemPricing({
      mrp: 1000,
      cost: 500,
      discountType: "flat",
      discountValue: 500,
      quantity: 1,
    });
    assert.equal(pricing.finalUnitPrice, 500);
    assert.equal(pricing.unitDiscount, 500);
    assert.equal(pricing.finalUnitPrice >= 500, true);
  });

  // Case 14: Discount that would go below cost
  it("validates discount that would go below cost: rejected with maximum allowed discount", () => {
    // Flat discount exceeding allowable margin (1000 - 500 = 500 max)
    const flatExceeded = validateItemPriceAndDiscount({
      mrp: 1000,
      cost: 500,
      discountType: "flat",
      discountValue: 600, // would make price 400 < 500
    });
    assert.equal(flatExceeded.isValid, false);
    assert.ok(
      flatExceeded.discountError.includes("below cost"),
      "must reject discount exceeding margin"
    );
    assert.ok(
      flatExceeded.discountError.includes("Max allowed: ₹500"),
      "must show max allowed discount"
    );

    // Percent discount exceeding allowable margin (50% max)
    const pctExceeded = validateItemPriceAndDiscount({
      mrp: 1000,
      cost: 500,
      discountType: "percent",
      discountValue: 60, // 60% = 600, would make price 400 < 500
    });
    assert.equal(pctExceeded.isValid, false);
    assert.ok(
      pctExceeded.discountError.includes("below cost"),
      "must reject percent discount exceeding margin"
    );
    assert.ok(
      pctExceeded.discountError.includes("Max allowed: 50%"),
      "must show max allowed percent"
    );
  });

  // Case 15: Quantity > 1 with price and discount
  it("calculates quantity > 1 with custom selling price and discount correctly", () => {
    const pricing = calculateItemPricing({
      mrp: 1200, // custom price
      cost: 600,
      discountType: "flat",
      discountValue: 200,
      quantity: 4,
    });
    assert.equal(pricing.mrp, 1200);
    assert.equal(pricing.unitDiscount, 200);
    assert.equal(pricing.finalUnitPrice, 1000);
    assert.equal(pricing.lineTotal, 4000); // 1000 * 4
    assert.equal(pricing.totalMrp, 4800); // 1200 * 4
    assert.equal(pricing.totalDiscount, 800); // 200 * 4
  });

  // Case 16: Invalid inputs (empty, zero, negative, non-numeric)
  it("validates and blocks invalid inputs appropriately", () => {
    // Empty price
    const emptyPrice = validateItemPriceAndDiscount({ mrp: "", cost: 500 });
    assert.equal(emptyPrice.isValid, false);
    assert.ok(emptyPrice.priceError.includes("cannot be empty"));

    // Zero price
    const zeroPrice = validateItemPriceAndDiscount({ mrp: 0, cost: 500 });
    assert.equal(zeroPrice.isValid, false);
    assert.ok(zeroPrice.priceError.includes("greater than ₹0"));

    // Negative price
    const negPrice = validateItemPriceAndDiscount({ mrp: -100, cost: 500 });
    assert.equal(negPrice.isValid, false);

    // Non-numeric price
    const nanPrice = validateItemPriceAndDiscount({ mrp: "abc", cost: 500 });
    assert.equal(nanPrice.isValid, false);

    // Negative discount
    const negDisc = validateItemPriceAndDiscount({
      mrp: 1000,
      cost: 500,
      discountType: "flat",
      discountValue: -50,
    });
    assert.equal(negDisc.isValid, false);
    assert.ok(negDisc.discountError.includes("cannot be negative"));

    // Percent discount > 100
    const over100Disc = validateItemPriceAndDiscount({
      mrp: 1000,
      cost: 500,
      discountType: "percent",
      discountValue: 120,
    });
    assert.equal(over100Disc.isValid, false);
    assert.ok(over100Disc.discountError.includes("cannot exceed 100%"));
  });
});
