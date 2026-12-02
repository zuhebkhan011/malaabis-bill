const assert = require("assert");

async function runNewBillStabilityTests() {
  const { calculateBillPricing, calculateItemPricing } = await import("../../frontend/src/utils/pricing.js");
  console.log("==========================================================");
  console.log("   NEW BILL COMPONENT & DATA-FLOW STABILITY TESTS");
  console.log("==========================================================");

  let passed = 0;
  let failed = 0;

  function test(name, fn) {
    try {
      fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (e) {
      console.error(`  [FAIL] ${name}:`, e.message);
      failed++;
    }
  }

  // TEST 1: calculateBillPricing with empty cart
  test("TEST 1: calculateBillPricing with completely empty cart", () => {
    const res = calculateBillPricing([], "NONE", "", "");
    assert.ok(Array.isArray(res.items), "items must be an array");
    assert.ok(Array.isArray(res.evaluatedItems), "evaluatedItems must be an array");
    assert.strictEqual(res.items.length, 0);
    assert.strictEqual(res.grossSubtotal, 0);
    assert.strictEqual(res.totalItemDiscount, 0);
    assert.strictEqual(res.grandTotal, 0);
  });

  // TEST 2: calculateBillPricing with null/undefined cart
  test("TEST 2: calculateBillPricing with null/undefined cart", () => {
    const res = calculateBillPricing(null, "NONE", "", "");
    assert.ok(Array.isArray(res.items));
    assert.strictEqual(res.items.length, 0);
  });

  // TEST 3: calculateBillPricing with items missing MRP, size, or discount
  test("TEST 3: calculateBillPricing with items missing MRP, size, or discount", () => {
    const legacyItems = [
      { name: "Vintage Kurti", price: 1500 }, // no mrp, no size, no discount
      { name: "Silk Dupatta", originalPrice: 800, customPrice: 700 } // legacy custom price
    ];
    const res = calculateBillPricing(legacyItems, "NONE", "", "");
    assert.strictEqual(res.items.length, 2);
    assert.strictEqual(res.items[0].mrp, 1500);
    assert.strictEqual(res.items[0].finalUnitPrice, 1500);
    assert.strictEqual(res.items[1].unitDiscount, 100);
    assert.strictEqual(res.items[1].finalUnitPrice, 700);
  });

  // TEST 4: calculateBillPricing with item-level and bill-level discount combined
  test("TEST 4: calculateBillPricing with item-level and bill-level discount", () => {
    const items = [
      { name: "Dress A", mrp: 5000, discount: 500, discountType: "fixed", quantity: 1, size: "M" },
      { name: "Dress B", mrp: 4000, discount: 10, discountType: "percent", quantity: 1, size: "L" }
    ];
    // Dress A: 5000 - 500 = 4500
    // Dress B: 4000 - 400 = 3600
    // Subtotal after item discounts = 8100
    // Bill discount = 100 flat
    // Grand Total = 8000
    const res = calculateBillPricing(items, "flat", 100, "");
    assert.strictEqual(res.grossSubtotal, 9000);
    assert.strictEqual(res.totalItemDiscount, 900);
    assert.strictEqual(res.subtotalAfterItemDiscount, 8100);
    assert.strictEqual(res.billDiscountAmount, 100);
    assert.strictEqual(res.grandTotal, 8000);
  });

  // TEST 5: Cart Items keying with size
  test("TEST 5: Cart items keying allows same product with different sizes", () => {
    const prod = { _id: "prod-1", name: "Anarkali", price: 3000 };
    const cart = [
      { ...prod, cartItemId: "prod-1-M", size: "M", quantity: 1 },
      { ...prod, cartItemId: "prod-1-L", size: "L", quantity: 2 }
    ];
    const res = calculateBillPricing(cart, "NONE", "", "");
    assert.strictEqual(res.items.length, 2);
    assert.strictEqual(res.grossSubtotal, 9000); // 3000*1 + 3000*2
  });

  // TEST 6: WhatsApp Message Generation doesn't crash on missing customer or items
  test("TEST 6: WhatsApp sharing text formatting safety with empty invoice", () => {
    const invoice = {
      invoiceNumber: "INV-1001",
      customerName: "",
      customerMobile: "",
      items: [],
      subtotal: 0,
      total: 0,
      paymentMethod: "CASH"
    };

    const digitsOnly = String(invoice.customerMobile || "").replace(/\D/g, "");
    const itemLines = (invoice.items || [])
      .map((item) => `- ${item.quantity} x ${item.name}`)
      .join("\n");

    const message = [
      `🛍️ Malaabis Studio Invoice #${invoice.invoiceNumber}`,
      `👤 Customer: ${invoice.customerName || "Walk-in Customer"}`,
      `\nItems:\n${itemLines || "None"}`,
      `💰 Grand Total: ₹${invoice.total}`,
      `Payment: ${invoice.paymentMethod || "CASH"}`
    ].join("\n");

    assert.ok(message.includes("Walk-in Customer"));
    assert.ok(message.includes("INV-1001"));
  });

  // TEST 7: Search filter resilience with undefined products or empty list
  test("TEST 7: Search filter resilience with undefined products or empty list", () => {
    const runFilter = (products, query) => {
      const safe = Array.isArray(products) ? products : [];
      const q = String(query || "").trim().toLowerCase();
      if (!q) return safe;
      return safe.filter((p) => {
        if (!p) return false;
        const nameStr = p.name ? String(p.name).toLowerCase() : "";
        const skuStr = p.sku ? String(p.sku).toLowerCase() : "";
        return nameStr.includes(q) || skuStr.includes(q);
      });
    };

    assert.strictEqual(runFilter(null, "dress").length, 0);
    assert.strictEqual(runFilter([], "dress").length, 0);
    assert.strictEqual(runFilter([{ name: "Embroidered Gown" }], "").length, 1);
    assert.strictEqual(runFilter([{ name: "Embroidered Gown" }], "gown").length, 1);
    assert.strictEqual(runFilter([{ name: "Embroidered Gown" }], "saree").length, 0);
  });

  // TEST 8: Malaabis Studio printed receipt discount cut reproduction (user invoice scenario)
  test("TEST 8: User invoice scenario - Helis green (13200-3300), Khudabaksh (13200-3300), Brown (12400-3100)", () => {
    const receiptItems = [
      { name: "Helis green", mrp: 13200, discount: 3300, discountType: "fixed", quantity: 1, size: "Free Size" },
      { name: "Khudabaksh", mrp: 13200, discount: 3300, discountType: "fixed", quantity: 1, size: "Free Size" },
      { name: "Brown", mrp: 12400, discount: 3100, discountType: "fixed", quantity: 1, size: "Free Size" }
    ];

    const res = calculateBillPricing(receiptItems, "NONE", "", "");
    assert.strictEqual(res.grossSubtotal, 38800, "Subtotal (MRP) must be 38,800");
    assert.strictEqual(res.totalItemDiscount, 9700, "Item Discounts sum must be 9,700");
    assert.strictEqual(res.grandTotal, 29100, "Grand total must be 38,800 - 9,700 = 29,100");

    assert.strictEqual(res.items[0].finalUnitPrice, 9900, "Helis green final price must be 9,900");
    assert.strictEqual(res.items[0].lineTotal, 9900, "Helis green line total must be 9,900");

    assert.strictEqual(res.items[1].finalUnitPrice, 9900, "Khudabaksh final price must be 9,900");
    assert.strictEqual(res.items[1].lineTotal, 9900, "Khudabaksh line total must be 9,900");

    assert.strictEqual(res.items[2].finalUnitPrice, 9300, "Brown final price must be 9,300");
    assert.strictEqual(res.items[2].lineTotal, 9300, "Brown line total must be 9,300");
  });

  // TEST 9: Server-side validation rejects price below cost and discount below cost
  test("TEST 9: Server-side enforcement rejects price below cost and discount below cost", async () => {
    const { validateItemPriceAndDiscount } = await import("../../frontend/src/utils/pricing.js");

    // Price below cost rejection
    const priceBelowCost = validateItemPriceAndDiscount({ mrp: 400, cost: 500 });
    assert.strictEqual(priceBelowCost.isValid, false);
    assert.ok(priceBelowCost.priceError.includes("Cannot be below cost"));

    // Discount bringing price below cost rejection
    const discBelowCost = validateItemPriceAndDiscount({ mrp: 1000, cost: 800, discountType: "flat", discountValue: 300 });
    assert.strictEqual(discBelowCost.isValid, false);
    assert.ok(discBelowCost.discountError.includes("below cost"));
  });

  console.log("==========================================================");
  console.log(`RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log("==========================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runNewBillStabilityTests().catch((e) => {
  console.error("Fatal error:", e);
  process.exit(1);
});
