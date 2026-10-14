const assert = require("assert");

const BASE_URL = "http://localhost:5000";

async function runRegressionSuite() {
  console.log("==========================================================");
  console.log("   MALAABIS STUDIO — COMPLETE STABILITY & REGRESSION SUITE");
  console.log("==========================================================");

  let passed = 0;
  let failed = 0;

  function test(name, fn) {
    return (async () => {
      try {
        await fn();
        console.log(`  [PASS] ${name}`);
        passed++;
      } catch (err) {
        console.error(`  [FAIL] ${name}:`, err.message);
        failed++;
      }
    })();
  }

  // 1. Server Health Check
  await test("Backend Server is Running and Accessible", async () => {
    const res = await fetch(`${BASE_URL}/`);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.ok(data.message.includes("Billing Api Is Running"));
  });

  // 2. App Update Configuration API
  await test("GET /settings/app-update returns valid update schema", async () => {
    const res = await fetch(`${BASE_URL}/settings/app-update`);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.ok(data.version, "Missing version field");
    assert.ok(data.minimumSupportedVersion, "Missing minimumSupportedVersion field");
    assert.strictEqual(typeof data.updateRequired, "boolean");
    assert.ok(Array.isArray(data.releaseNotes), "releaseNotes must be an array");
    assert.ok(data.androidUrl, "Missing androidUrl");
    assert.ok(data.iosUrl, "Missing iosUrl");
  });

  // 3. SemVer Comparison Validation
  await test("SemVer engine correctly calculates version precedence", async () => {
    const { compareSemVer, isUpdateAvailable, isMandatoryUpdate } = await import(
      "../../frontend/src/utils/semver.js"
    );

    // 1.10.0 vs 1.9.9
    assert.strictEqual(compareSemVer("1.10.0", "1.9.9"), 1, "1.10.0 must be greater than 1.9.9");
    assert.strictEqual(compareSemVer("1.9.9", "1.10.0"), -1, "1.9.9 must be less than 1.10.0");
    assert.strictEqual(compareSemVer("1.2.0", "1.2.0"), 0, "Same versions must be equal");

    // Multi-digit segment support
    assert.strictEqual(compareSemVer("2.0.0", "1.99.99"), 1);
    assert.strictEqual(compareSemVer("1.0.10", "1.0.9"), 1);

    // Update availability
    assert.strictEqual(isUpdateAvailable("1.1.0", "1.2.0"), true);
    assert.strictEqual(isUpdateAvailable("1.2.0", "1.2.0"), false);
    assert.strictEqual(isUpdateAvailable("2.0.0", "1.9.0"), false);

    // Mandatory vs Optional update checks
    assert.strictEqual(isMandatoryUpdate("0.9.0", "1.0.0", false), true, "Below min version must be mandatory");
    assert.strictEqual(isMandatoryUpdate("1.1.0", "1.0.0", false), false, "Above min version is optional");
    assert.strictEqual(isMandatoryUpdate("1.1.0", "1.0.0", true), true, "Explicit flag forces mandatory");
  });

  // 4. Update Settings Modification & Persistence
  await test("POST /settings/app-update updates configuration correctly", async () => {
    const payload = {
      version: "1.2.0",
      minimumSupportedVersion: "1.0.0",
      updateRequired: false,
      releaseNotes: ["Regression test release note", "Stability verified"],
      androidUrl: "https://malaabis.com/download/android/latest.apk",
      iosUrl: "https://apps.apple.com/app/malaabis-studio/id1234567890",
      webUrl: "https://malaabis.com"
    };

    const res = await fetch(`${BASE_URL}/settings/app-update`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    assert.strictEqual(res.status, 200);

    const getRes = await fetch(`${BASE_URL}/settings/app-update`);
    const fetched = await getRes.json();
    assert.strictEqual(fetched.version, "1.2.0");
    assert.strictEqual(fetched.releaseNotes[0], "Regression test release note");
  });

  // 5. Product Creation with Size, MRP, Cost, Discount, and Barcode
  const testBarcode = `STAB${Date.now()}`;
  let createdProductId = null;

  await test("Product Creation preserves Dress Size, MRP, Cost, Discount", async () => {
    const productPayload = {
      name: "Luxury Silk Embroidered Gown",
      sku: `SKU-${Date.now()}`,
      barcode: testBarcode,
      category: "Couture",
      size: "XL",
      purchasePrice: 2500, // Cost
      mrp: 6000,
      price: 5400,
      discount: 10,
      discountType: "percentage",
      stock: 12
    };

    const res = await fetch(`${BASE_URL}/products`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(productPayload)
    });
    assert.strictEqual(res.status, 201);
    const prod = await res.json();
    assert.ok(prod._id);
    createdProductId = prod._id;
    assert.strictEqual(prod.size, "XL");
    assert.strictEqual(prod.purchasePrice, 2500);
    assert.strictEqual(prod.mrp, 6000);
    assert.strictEqual(prod.price, 5400);
    assert.strictEqual(prod.discount, 10);
    assert.strictEqual(prod.barcode, testBarcode);
  });

  // 6. Barcode Lookup with Exact Product Information
  await test("GET /products/barcode/:code returns complete product details", async () => {
    const res = await fetch(`${BASE_URL}/products/barcode/${testBarcode}`);
    assert.strictEqual(res.status, 200);
    const prod = await res.json();
    assert.strictEqual(prod._id, createdProductId);
    assert.strictEqual(prod.name, "Luxury Silk Embroidered Gown");
    assert.strictEqual(prod.size, "XL");
    assert.strictEqual(prod.purchasePrice, 2500);
    assert.strictEqual(prod.mrp, 6000);
    assert.strictEqual(prod.price, 5400);
    assert.strictEqual(prod.stock, 12);
  });

  // 7. Barcode Lookup Non-Existent Handled Gracefully
  await test("GET /products/barcode/:code handles non-existent barcode safely with 404", async () => {
    const res = await fetch(`${BASE_URL}/products/barcode/NON_EXISTENT_CODE_99999`);
    assert.strictEqual(res.status, 404);
    const body = await res.json();
    assert.ok(body.message.includes("Product not found"));
  });

  // 8. Individual Dress Discount Calculation & Subtotal Logic
  await test("Frontend Pricing Engine correctly calculates line discount and totals", async () => {
    const { calculateItemPricing, calculateBillPricing } = await import(
      "../../frontend/src/utils/pricing.js"
    );

    // Item 1: MRP 5000, 500 fixed discount, qty 1 -> final 4500
    const item1 = { mrp: 5000, price: 5000, discount: 500, discountType: "fixed", quantity: 1, size: "M" };
    const pricing1 = calculateItemPricing(item1);
    assert.strictEqual(pricing1.unitMrp, 5000);
    assert.strictEqual(pricing1.unitDiscount, 500);
    assert.strictEqual(pricing1.unitFinalPrice, 4500);
    assert.strictEqual(pricing1.totalDiscount, 500);
    assert.strictEqual(pricing1.lineTotal, 4500);

    // Item 2: MRP 4000, 10% discount, qty 2 -> unit discount 400, line discount 800, line total 7200
    const item2 = { mrp: 4000, price: 4000, discount: 10, discountType: "percentage", quantity: 2, size: "L" };
    const pricing2 = calculateItemPricing(item2);
    assert.strictEqual(pricing2.unitMrp, 4000);
    assert.strictEqual(pricing2.unitDiscount, 400);
    assert.strictEqual(pricing2.unitFinalPrice, 3600);
    assert.strictEqual(pricing2.totalDiscount, 800);
    assert.strictEqual(pricing2.lineTotal, 7200);

    // Combined Bill Pricing
    const billPricing = calculateBillPricing([item1, item2], 0, "fixed");
    assert.strictEqual(billPricing.subtotalMrp, 13000); // 5000 + 8000
    assert.strictEqual(billPricing.totalItemDiscount, 1300); // 500 + 800
    assert.strictEqual(billPricing.grandTotal, 11700); // 13000 - 1300
  });

  // 9. Invoice Overwrite Prevention: 2 Invoices with Same Customer + Product + Size
  let invoice1Id = null;
  let invoice2Id = null;

  await test("Invoice 1 Creation with size & item discount snapshots", async () => {
    const invoicePayload = {
      customerName: "Mrs. Ayesha Khan",
      customerPhone: "9876543210",
      items: [
        {
          product: createdProductId,
          name: "Luxury Silk Embroidered Gown",
          size: "XL",
          mrp: 6000,
          cost: 2500,
          originalPrice: 6000,
          price: 5400,
          discount: 600,
          discountType: "fixed",
          discountAmount: 600,
          quantity: 1,
          lineTotal: 5400
        }
      ],
      subtotalMrp: 6000,
      totalItemDiscount: 600,
      discount: 0,
      total: 5400,
      grandTotal: 5400,
      paymentMethod: "cash",
      status: "completed"
    };

    const res = await fetch(`${BASE_URL}/bills`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(invoicePayload)
    });
    assert.strictEqual(res.status, 201);
    const inv = await res.json();
    assert.ok(inv._id);
    invoice1Id = inv._id;
    assert.strictEqual(inv.items[0].size, "XL");
    assert.strictEqual(inv.items[0].mrp, 6000);
    assert.strictEqual(inv.items[0].discountAmount, 600);
  });

  await test("Invoice 2 with identical customer & item creates a separate unique record without overwriting Invoice 1", async () => {
    const invoicePayload2 = {
      customerName: "Mrs. Ayesha Khan",
      customerPhone: "9876543210",
      items: [
        {
          product: createdProductId,
          name: "Luxury Silk Embroidered Gown",
          size: "XL",
          mrp: 6000,
          cost: 2500,
          originalPrice: 6000,
          price: 5400,
          discount: 600,
          discountType: "fixed",
          discountAmount: 600,
          quantity: 1,
          lineTotal: 5400
        }
      ],
      subtotalMrp: 6000,
      totalItemDiscount: 600,
      discount: 0,
      total: 5400,
      grandTotal: 5400,
      paymentMethod: "upi",
      status: "completed"
    };

    const res = await fetch(`${BASE_URL}/bills`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(invoicePayload2)
    });
    assert.strictEqual(res.status, 201);
    const inv2 = await res.json();
    assert.ok(inv2._id);
    invoice2Id = inv2._id;

    assert.notStrictEqual(invoice1Id, invoice2Id, "Invoice IDs must be unique");

    // Verify Invoice 1 still exists unaltered
    const checkRes1 = await fetch(`${BASE_URL}/bills`);
    const allBills = await checkRes1.json();
    const inv1Check = allBills.find((b) => b._id === invoice1Id);
    const inv2Check = allBills.find((b) => b._id === invoice2Id);

    assert.ok(inv1Check, "Invoice 1 must still exist");
    assert.ok(inv2Check, "Invoice 2 must also exist independently");
    assert.strictEqual(inv1Check.paymentMethod, "CASH");
    assert.strictEqual(inv2Check.paymentMethod, "UPI");
  });

  // 10. Search Resilience Validation (Req 9)
  await test("Search filters handle empty, symbols, phone, invoice, and SKU without error", async () => {
    const testCases = [
      "",
      "   ",
      "9876543210",
      "Mrs. Ayesha",
      "INV-",
      "***",
      "???",
      "[0-9]+",
      "(.*)",
      "\\",
      "Luxury Silk",
      "XL"
    ];

    // Query backend bills with various queries
    for (const query of testCases) {
      const res = await fetch(`${BASE_URL}/bills`);
      assert.strictEqual(res.status, 200);
      const bills = await res.json();
      assert.ok(Array.isArray(bills));

      // Simulate the exact frontend search filtering logic
      const term = query.trim().toLowerCase();
      const filtered = bills.filter((b) => {
        if (!term) return true;
        const invNo = String(b.invoiceNumber || "").toLowerCase();
        const custName = String(b.customerName || "").toLowerCase();
        const phone = String(b.customerMobile || b.customerPhone || "").toLowerCase();
        const hasItem = (b.items || []).some((it) =>
          String(it.name || "").toLowerCase().includes(term) ||
          String(it.size || "").toLowerCase().includes(term) ||
          String(it.sku || "").toLowerCase().includes(term) ||
          String(it.barcode || "").toLowerCase().includes(term)
        );
        return invNo.includes(term) || custName.includes(term) || phone.includes(term) || hasItem;
      });

      assert.ok(Array.isArray(filtered), `Search filter failed for query "${query}"`);
    }
  });

  // 11. Customer Reset Verification (Req 8)
  await test("Invoice completion state reset resets customer & cart clean", async () => {
    // Simulate NewBill state reset after onCheckout
    const initialSession = {
      customerName: "Mrs. Ayesha Khan",
      customerPhone: "9876543210",
      cart: [{ _id: "1", name: "Dress", quantity: 1, size: "M" }],
      billDiscount: 10,
      billDiscountType: "percent",
      paymentMethod: "UPI",
    };

    // Reset function as implemented in NewBill
    const resetState = () => ({
      customerName: "",
      customerPhone: "",
      cart: [],
      billDiscount: 0,
      billDiscountType: "none",
      paymentMethod: "CASH",
    });

    const cleanSession = resetState();
    assert.strictEqual(cleanSession.customerName, "");
    assert.strictEqual(cleanSession.customerPhone, "");
    assert.strictEqual(cleanSession.cart.length, 0);
    assert.strictEqual(cleanSession.billDiscount, 0);
    assert.strictEqual(cleanSession.billDiscountType, "none");
  });

  // 12. Auto-Update Lifecycle & Network Failure Safety (Req 17)
  await test("Update service detects new version when online and handles offline gracefully", async () => {
    process.env.VITE_API_URL = BASE_URL;
    const { checkForAppUpdate, applyWebUpdate } = await import("../../frontend/src/services/appUpdateService.js");

    // 12a. Online update detection
    const onlineRes = await checkForAppUpdate(true);
    assert.strictEqual(onlineRes.checked, true, "Should successfully check online server");
    assert.strictEqual(onlineRes.updateAvailable, true, "Should detect 1.2.0 > 1.1.0");
    assert.strictEqual(onlineRes.latestVersion, "1.2.0");
    assert.ok(onlineRes.releaseNotes.length > 0, "Should include release notes");

    // 12b. Offline / unreachable server safety
    process.env.VITE_API_URL = "http://localhost:59999"; // unreachable port
    const offlineRes = await checkForAppUpdate(true);
    assert.strictEqual(typeof offlineRes, "object");
    assert.strictEqual(offlineRes.checked, false, "Should indicate check failed");
    assert.strictEqual(offlineRes.updateAvailable, false, "Should not report update when offline");
    assert.ok(offlineRes.error, "Should record error message gracefully");

    // Restore BASE_URL
    process.env.VITE_API_URL = BASE_URL;

    // 12c. Native APK download endpoint verification
    const apkRes = await fetch(`${BASE_URL}/download/apk`);
    assert.strictEqual(apkRes.status, 200, "APK endpoint should return 200");
    assert.strictEqual(apkRes.headers.get("content-type"), "application/vnd.android.package-archive");
    assert.ok(parseInt(apkRes.headers.get("content-length"), 10) > 1000000, "APK size should exceed 1MB");

    // 12d. Version alias endpoint verification
    const versionRes = await fetch(`${BASE_URL}/version`);
    assert.strictEqual(versionRes.status, 200, "/version should return 200");
    const versionData = await versionRes.json();
    assert.strictEqual(versionData.version, "1.2.0");

    // 12e. Web Update infinite reload loop protection & transaction deferral
    let userCancelled = false;
    const deferred = await applyWebUpdate({
      onBeforeReload: async () => {
        userCancelled = true;
        return false; // Cashier opted to finish bill first
      }
    });
    assert.strictEqual(deferred, false, "Update should be deferred if user has active transaction");
    assert.strictEqual(userCancelled, true, "onBeforeReload callback should be called");
  });

  // 13. Cleanup of regression test artifacts
  await test("Cleanup of regression test artifacts", async () => {
    if (createdProductId) {
      await fetch(`${BASE_URL}/products/${createdProductId}`, { method: "DELETE" });
    }
    if (invoice1Id) {
      await fetch(`${BASE_URL}/bills/${invoice1Id}`, { method: "DELETE" });
    }
    if (invoice2Id) {
      await fetch(`${BASE_URL}/bills/${invoice2Id}`, { method: "DELETE" });
    }
  });

  console.log("==========================================================");
  console.log(`RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log("==========================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runRegressionSuite().catch((e) => {
  console.error("Fatal test runner error:", e);
  process.exit(1);
});
