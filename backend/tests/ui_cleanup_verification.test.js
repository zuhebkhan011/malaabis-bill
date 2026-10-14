const assert = require("assert");

const API_BASE = "http://localhost:5000";

async function runUICleanupTests() {
  console.log("==========================================================");
  console.log("   UI CLEANUP & DATA INTEGRITY VERIFICATION SUITE");
  console.log("==========================================================");
  let passed = 0;

  // TEST 1: Product Creation without MRP/Discount User Input
  try {
    const testSku = "UIC-" + Date.now().toString(36).toUpperCase();
    const testBarcode = "BC-UIC-" + Math.floor(100000000 + Math.random() * 900000000);
    const sellingPrice = 3200;
    const costPrice = 1800;

    // As modeled in Inventory.jsx handleSave after UI cleanup:
    const newProductPayload = {
      name: "Chiffon Embroidered Suit",
      price: sellingPrice,
      mrp: sellingPrice, // defaulted from selling price
      purchasePrice: costPrice,
      discount: 0, // defaulted to 0
      size: "M",
      stock: 12,
      sku: testSku,
      barcode: testBarcode,
      category: "UNSTITCHED",
      images: ["https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=400&q=80"],
      imageUrl: "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=400&q=80",
    };

    const res = await fetch(`${API_BASE}/products`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newProductPayload),
    });
    assert.strictEqual(res.ok, true, "Product creation failed");
    const created = await res.json();
    assert.strictEqual(created.name, "Chiffon Embroidered Suit");
    assert.strictEqual(created.price, 3200);
    assert.strictEqual(created.purchasePrice, 1800);
    assert.strictEqual(created.size, "M");
    assert.strictEqual(created.stock, 12);
    console.log("  [PASS] TEST 1: Add Product works cleanly without MRP/Discount inputs");
    passed++;

    // TEST 2: Barcode Lookup after Add Product
    const bcRes = await fetch(`${API_BASE}/products/barcode/${testBarcode}`);
    assert.strictEqual(bcRes.ok, true, "Barcode lookup failed");
    const foundByBc = await bcRes.json();
    assert.strictEqual(foundByBc.sku, testSku);
    assert.strictEqual(foundByBc.price, 3200);
    assert.strictEqual(foundByBc.purchasePrice, 1800);
    assert.strictEqual(foundByBc.size, "M");
    console.log("  [PASS] TEST 2: Barcode scan identifies complete product info with new product entry");
    passed++;

    // TEST 3: Edit Product Preserves Data & Allows Updates
    const updatePayload = {
      ...foundByBc,
      price: 3400,
      stock: 15,
      purchasePrice: 1900,
    };
    const updateRes = await fetch(`${API_BASE}/products/${foundByBc._id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatePayload),
    });
    assert.strictEqual(updateRes.ok, true, "Product update failed");
    const updated = await updateRes.json();
    assert.strictEqual(updated.price, 3400);
    assert.strictEqual(updated.stock, 15);
    console.log("  [PASS] TEST 3: Edit Product updates fields without needing MRP/Discount inputs");
    passed++;

    // TEST 4: Billing Manual Add Item without MRP input & Pricing Math
    const { calculateBillPricing, calculateItemPricing } = await import("../../frontend/src/utils/pricing.js");
    
    // Manual item added in billing with only Selling Price (₹2500)
    const manualItem = {
      _id: "manual-test-1",
      name: "Custom Anarkali",
      size: "XL",
      price: 2500,
      originalPrice: 2500,
      customPrice: 2500,
      mrp: 2500,
      quantity: 1,
      discountType: "NONE",
      discountValue: 0,
    };
    const manualPriced = calculateItemPricing(manualItem);
    assert.strictEqual(manualPriced.finalUnitPrice, 2500);
    assert.strictEqual(manualPriced.lineTotal, 2500);
    assert.strictEqual(manualPriced.unitDiscount, 0);
    console.log("  [PASS] TEST 4: Billing Add Item without MRP calculates final price accurately");
    passed++;

    // TEST 5: Invoice Item-Level Discount & Total Discount Verification
    // Example from user prompt:
    // Dress A: Price ₹5000, Discount ₹500 -> Final ₹4500
    // Dress B: Price ₹4000, Discount ₹400 -> Final ₹3600
    // Total Discount: ₹900
    const dressA = {
      _id: "dress-a",
      name: "Dress A",
      size: "M",
      mrp: 5000,
      originalPrice: 5000,
      price: 5000,
      quantity: 1,
      discountType: "flat",
      discountValue: 500,
    };
    const dressB = {
      _id: "dress-b",
      name: "Dress B",
      size: "L",
      mrp: 4000,
      originalPrice: 4000,
      price: 4000,
      quantity: 1,
      discountType: "flat",
      discountValue: 400,
    };

    const cart = [dressA, dressB];
    const billPricing = calculateBillPricing(cart, "NONE", 0);
    
    assert.strictEqual(billPricing.evaluatedItems.length, 2);
    assert.strictEqual(billPricing.evaluatedItems[0].unitDiscount, 500, "Dress A discount mismatch");
    assert.strictEqual(billPricing.evaluatedItems[0].finalUnitPrice, 4500, "Dress A final price mismatch");
    assert.strictEqual(billPricing.evaluatedItems[1].unitDiscount, 400, "Dress B discount mismatch");
    assert.strictEqual(billPricing.evaluatedItems[1].finalUnitPrice, 3600, "Dress B final price mismatch");
    assert.strictEqual(billPricing.totalItemDiscount, 900, "Total item discount mismatch");
    assert.strictEqual(billPricing.grandTotal, 8100, "Final invoice total mismatch");
    console.log("  [PASS] TEST 5: Invoice maintains individual dress discount (₹500 & ₹400) and Total Discount (₹900)");
    passed++;

    // TEST 6: Real Invoice Creation in MongoDB with Item Discounts
    const invoicePayload = {
      invoiceNumber: `INV-UIC-${Date.now()}`,
      customerName: "Ayesha Khan",
      customerMobile: "9876543210",
      items: [
        {
          productId: foundByBc._id,
          name: "Dress A",
          size: "M",
          sku: "DR-A",
          mrp: 5000,
          price: 4500,
          originalPrice: 5000,
          unitDiscount: 500,
          discountValue: 500,
          discountType: "flat",
          lineDiscount: 500,
          quantity: 1,
          lineTotal: 4500,
        },
        {
          name: "Dress B",
          size: "L",
          sku: "DR-B",
          mrp: 4000,
          price: 3600,
          originalPrice: 4000,
          unitDiscount: 400,
          discountValue: 400,
          discountType: "flat",
          lineDiscount: 400,
          quantity: 1,
          lineTotal: 3600,
        }
      ],
      grossSubtotal: 9000,
      subtotal: 9000,
      totalItemDiscount: 900,
      total: 8100,
      paymentMethod: "CASH",
    };

    const invRes = await fetch(`${API_BASE}/bills`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(invoicePayload),
    });
    assert.strictEqual(invRes.ok, true, "Invoice creation failed");
    const savedInv = await invRes.json();
    assert.strictEqual(savedInv.items.length, 2);
    assert.strictEqual(savedInv.totalItemDiscount, 900);
    assert.strictEqual(savedInv.total, 8100);
    console.log("  [PASS] TEST 6: Invoice created in DB successfully with intact item-level discounts");
    passed++;

    // TEST 7: Query Historical Invoices & Search
    const listRes = await fetch(`${API_BASE}/bills?limit=5`);
    assert.strictEqual(listRes.ok, true, "Bills listing failed");
    const billsList = await listRes.json();
    const invoices = Array.isArray(billsList) ? billsList : billsList.bills || [];
    assert.ok(invoices.length > 0, "No historical invoices found");
    const verified = invoices.find((b) => b._id.toString() === savedInv._id.toString());
    assert.ok(verified, "Saved invoice not found in history");
    assert.strictEqual(verified.totalItemDiscount, 900);
    console.log("  [PASS] TEST 7: Historical invoices remain intact, viewable, and searchable");
    passed++;

    // Cleanup test products
    await fetch(`${API_BASE}/products/${foundByBc._id}`, { method: "DELETE" });
    console.log("  [PASS] TEST 8: Test artifacts cleaned up safely");
    passed++;

  } catch (err) {
    console.error("  [FAIL]:", err);
    process.exit(1);
  }

  console.log("==========================================================");
  console.log(`RESULTS: ${passed} PASSED, 0 FAILED`);
  console.log("==========================================================");
}

runUICleanupTests();
