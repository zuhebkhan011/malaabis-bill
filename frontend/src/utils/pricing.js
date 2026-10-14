/**
 * Unified Pricing & Discount Engine for Malaabis Studio
 * Single source of truth across Cart, Checkout, Invoices, PDF, and Print.
 */

/**
 * Calculate pricing for a single line item
 * @param {Object} item 
 * @returns {Object} item with normalized mrp, unitDiscount, finalUnitPrice, lineTotal, etc.
 */
export function calculateItemPricing(item) {
  if (!item) {
    return {
      mrp: 0,
      cost: 0,
      discountType: "none",
      discountValue: 0,
      unitDiscount: 0,
      finalUnitPrice: 0,
      quantity: 1,
      lineTotal: 0,
      totalDiscount: 0,
    };
  }

  // MRP is the base original list price before discounts
  const mrp = Math.max(0, Number(item.mrp ?? item.originalPrice ?? item.price ?? 0));
  const cost = Math.max(0, Number(item.cost ?? item.purchasePrice ?? 0));
  const quantity = Math.max(1, Number(item.quantity ?? 1));

  const type = String(item.discountType || "none").toLowerCase();
  const val = Math.max(0, Number(item.discountValue ?? item.discount ?? 0));

  let unitDiscount = 0;
  if (type === "percent" || type === "percentage") {
    unitDiscount = Math.round(mrp * (val / 100));
  } else if (type === "flat" || type === "fixed") {
    unitDiscount = Math.min(val, mrp);
  } else if (item.discountAmount && Number(item.discountAmount) > 0) {
    unitDiscount = Math.min(Number(item.discountAmount), mrp);
  } else if (item.customPrice !== undefined && item.customPrice !== null && Number(item.customPrice) < mrp) {
    // Legacy price override compatibility
    unitDiscount = Math.max(0, mrp - Number(item.customPrice));
  }

  // Bound unitDiscount
  unitDiscount = Math.min(mrp, Math.max(0, unitDiscount));
  const finalUnitPrice = Math.max(0, mrp - unitDiscount);
  const lineTotal = finalUnitPrice * quantity;
  const totalDiscount = unitDiscount * quantity;

  return {
    mrp,
    unitMrp: mrp,
    cost,
    discountType: type,
    discountValue: val,
    unitDiscount,
    finalUnitPrice,
    unitFinalPrice: finalUnitPrice,
    effectivePrice: finalUnitPrice,
    price: finalUnitPrice,
    quantity,
    lineTotal,
    totalDiscount,
    lineDiscount: totalDiscount,
    discountAmount: totalDiscount,
  };
}

/**
 * Calculate bill-level pricing given an array of items and overall bill discount
 * @param {Array} items 
 * @param {String} billDiscountType - "none" | "flat" | "percent"
 * @param {Number} billDiscountValue 
 * @param {String} promoCode 
 * @returns {Object}
 */
export function calculateBillPricing(items = [], billDiscountType = "none", billDiscountValue = 0, promoCode = "") {
  let grossSubtotal = 0;
  let itemDiscountTotal = 0;

  const safeInputItems = Array.isArray(items) ? items : [];

  const evaluatedItems = safeInputItems.map((it) => {
    const calc = calculateItemPricing(it);
    grossSubtotal += calc.mrp * calc.quantity;
    itemDiscountTotal += calc.totalDiscount;
    return {
      ...it,
      ...calc,
      price: calc.finalUnitPrice,
      effectivePrice: calc.finalUnitPrice,
      finalUnitPrice: calc.finalUnitPrice,
      discountAmount: calc.totalDiscount,
      unitDiscount: calc.unitDiscount,
      totalDiscount: calc.totalDiscount,
      lineDiscount: calc.totalDiscount,
      lineTotal: calc.lineTotal,
    };
  });

  const subtotalAfterItemDiscount = Math.max(0, grossSubtotal - itemDiscountTotal);

  const cleanPromo = String(promoCode || "").trim().toUpperCase();
  const promoDiscount = cleanPromo === "MALAABIS10" ? Math.round(subtotalAfterItemDiscount * 0.1) : 0;

  const normBillType = String(billDiscountType || "none").toLowerCase();
  const normBillVal = Math.max(0, Number(billDiscountValue || 0));

  let manualBillDiscount = 0;
  if (normBillType === "percent" || normBillType === "percentage") {
    manualBillDiscount = Math.round(subtotalAfterItemDiscount * (normBillVal / 100));
  } else if (normBillType === "flat") {
    manualBillDiscount = Math.min(normBillVal, subtotalAfterItemDiscount);
  }

  const billDiscountAmount = Math.min(subtotalAfterItemDiscount, manualBillDiscount + promoDiscount);
  const grandTotal = Math.max(0, subtotalAfterItemDiscount - billDiscountAmount);
  const totalOverallDiscount = itemDiscountTotal + billDiscountAmount;

  return {
    evaluatedItems: Array.isArray(evaluatedItems) ? evaluatedItems : [],
    items: Array.isArray(evaluatedItems) ? evaluatedItems : [],
    grossSubtotal,
    subtotalMrp: grossSubtotal,
    itemDiscountTotal,
    totalItemDiscount: itemDiscountTotal,
    subtotalAfterItemDiscount,
    billDiscountAmount,
    grandTotal,
    totalOverallDiscount,
    totalDiscount: totalOverallDiscount,
  };
}
