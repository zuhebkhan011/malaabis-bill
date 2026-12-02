/**
 * Unified Pricing & Discount Engine for Malaabis Studio
 * Single source of truth across Cart, Checkout, Invoices, PDF, and Print.
 */

import { formatINR } from "./currency.js";

/**
 * Format discount for invoice tables and summaries
 * - Flat discount: "-₹500"
 * - Percent discount: "-10% (₹250)"
 * - No discount: "—"
 * 
 * @param {Object} item
 * @returns {string}
 */
export function formatDiscountLabel(item) {
  if (!item) return "—";
  const unitDiscount = Number(item.unitDiscount ?? item.discountAmount ?? 0);
  if (unitDiscount <= 0) return "—";

  const type = String(item.discountType || "none").toLowerCase();
  const val = Number(item.discountValue || 0);

  if ((type === "percent" || type === "percentage") && val > 0) {
    return `-${val}% (${formatINR(unitDiscount)})`;
  }
  return `-${formatINR(unitDiscount)}`;
}

/**
 * Calculate maximum allowable discount so that finalUnitPrice does not fall below cost
 * @param {number} mrp - Base selling price
 * @param {number} cost - Product cost
 * @returns {{ maxFlatDiscount: number, maxPercentDiscount: number }}
 */
export function getMaxAllowedDiscount(mrp = 0, cost = 0) {
  const numMrp = Math.max(0, Number(mrp) || 0);
  const numCost = Math.max(0, Number(cost) || 0);
  const maxFlatDiscount = Math.max(0, numMrp - numCost);
  const maxPercentDiscount = numMrp > 0 ? Math.floor((maxFlatDiscount / numMrp) * 100) : 0;
  return { maxFlatDiscount, maxPercentDiscount };
}

/**
 * Validate editable selling price and discount against product cost
 * @param {Object} params
 * @param {number|string} params.mrp - Selling price / base price
 * @param {number|string} params.cost - Product cost
 * @param {string} params.discountType - 'none' | 'flat' | 'percent'
 * @param {number|string} params.discountValue - Discount value input
 * @returns {Object} validation result with error messages and max allowances
 */
export function validateItemPriceAndDiscount({ mrp, cost = 0, discountType = "none", discountValue = 0 }) {
  const rawMrpStr = String(mrp !== null && mrp !== undefined ? mrp : "").trim();
  const numCost = Math.max(0, Number(cost) || 0);

  if (rawMrpStr === "") {
    return {
      isValid: false,
      priceError: "Selling price cannot be empty.",
      discountError: null,
      maxAllowedDiscount: 0,
      maxPercentDiscount: 0,
    };
  }

  const numMrp = Number(rawMrpStr);
  if (isNaN(numMrp) || numMrp <= 0) {
    return {
      isValid: false,
      priceError: "Selling price must be greater than ₹0.",
      discountError: null,
      maxAllowedDiscount: 0,
      maxPercentDiscount: 0,
    };
  }

  if (numCost > 0 && numMrp < numCost) {
    return {
      isValid: false,
      priceError: `Cannot be below cost (${formatINR(numCost)})`,
      discountError: null,
      maxAllowedDiscount: 0,
      maxPercentDiscount: 0,
    };
  }

  const { maxFlatDiscount, maxPercentDiscount } = getMaxAllowedDiscount(numMrp, numCost);

  const rawType = String(discountType || "none").toLowerCase();
  const rawValStr = String(discountValue !== null && discountValue !== undefined ? discountValue : "").trim();
  const numVal = Number(rawValStr) || 0;

  if (rawValStr !== "" && (isNaN(Number(rawValStr)) || Number(rawValStr) < 0)) {
    return {
      isValid: false,
      priceError: null,
      discountError: "Discount cannot be negative.",
      maxAllowedDiscount: maxFlatDiscount,
      maxPercentDiscount,
    };
  }

  if (rawType === "percent" || rawType === "percentage") {
    if (numVal > 100) {
      return {
        isValid: false,
        priceError: null,
        discountError: "Percent discount cannot exceed 100%.",
        maxAllowedDiscount: maxFlatDiscount,
        maxPercentDiscount,
      };
    }
    const computedUnitDiscount = Math.round(numMrp * (numVal / 100));
    if (numCost > 0 && numMrp - computedUnitDiscount < numCost) {
      return {
        isValid: false,
        priceError: null,
        discountError: `Discount brings price below cost (${formatINR(numCost)}). Max allowed: ${maxPercentDiscount}%`,
        maxAllowedDiscount: maxFlatDiscount,
        maxPercentDiscount,
      };
    }
  } else if (rawType === "flat" || rawType === "fixed") {
    if (numCost > 0 && numVal > maxFlatDiscount) {
      return {
        isValid: false,
        priceError: null,
        discountError: `Discount brings price below cost (${formatINR(numCost)}). Max allowed: ${formatINR(maxFlatDiscount)}`,
        maxAllowedDiscount: maxFlatDiscount,
        maxPercentDiscount,
      };
    } else if (numCost === 0 && numVal > numMrp) {
      return {
        isValid: false,
        priceError: null,
        discountError: `Discount cannot exceed price (${formatINR(numMrp)}).`,
        maxAllowedDiscount: maxFlatDiscount,
        maxPercentDiscount,
      };
    }
  }

  return {
    isValid: true,
    priceError: null,
    discountError: null,
    maxAllowedDiscount: maxFlatDiscount,
    maxPercentDiscount,
  };
}

/**
 * Calculate pricing for a single line item
 * @param {Object} item 
 * @returns {Object} item with normalized mrp, unitDiscount, finalUnitPrice, lineTotal, etc.
 */
export function calculateItemPricing(item) {
  if (!item) {
    return {
      mrp: 0,
      unitMrp: 0,
      cost: 0,
      discountType: "none",
      discountValue: 0,
      unitDiscount: 0,
      discountAmount: 0,
      finalUnitPrice: 0,
      unitFinalPrice: 0,
      effectivePrice: 0,
      price: 0,
      quantity: 1,
      qty: 1,
      lineTotal: 0,
      totalDiscount: 0,
      lineDiscount: 0,
      totalMrp: 0,
    };
  }

  // MRP is the base original list price before discounts
  const mrp = Math.max(0, Number(item.mrp ?? item.originalPrice ?? item.price ?? item.unitPrice ?? 0));
  const cost = Math.max(0, Number(item.cost ?? item.purchasePrice ?? 0));
  const quantity = Math.max(1, Number(item.quantity ?? item.qty ?? 1));

  const rawType = String(item.discountType || "none").toLowerCase();
  const isPercent = rawType === "percent" || rawType === "percentage";
  const isFlat = rawType === "flat" || rawType === "fixed";

  let val = Math.max(0, Number(item.discountValue ?? item.discount ?? 0));
  let unitDiscount = 0;

  if (isPercent) {
    val = Math.min(100, Math.max(0, val));
    unitDiscount = Math.round(mrp * (val / 100));
  } else if (isFlat) {
    if (val > 0) {
      unitDiscount = Math.min(val, mrp);
    } else if (item.unitDiscount !== undefined && Number(item.unitDiscount) > 0) {
      unitDiscount = Math.min(Number(item.unitDiscount), mrp);
    } else if (item.discountAmount && Number(item.discountAmount) > 0) {
      const rawAmt = Number(item.discountAmount);
      unitDiscount = rawAmt > mrp ? Math.min(Math.round(rawAmt / quantity), mrp) : Math.min(rawAmt, mrp);
    }
  } else if (item.unitDiscount !== undefined && Number(item.unitDiscount) > 0) {
    unitDiscount = Math.min(Number(item.unitDiscount), mrp);
  } else if (item.discountAmount && Number(item.discountAmount) > 0) {
    const rawAmt = Number(item.discountAmount);
    unitDiscount = rawAmt > mrp ? Math.min(Math.round(rawAmt / quantity), mrp) : Math.min(rawAmt, mrp);
  } else if (item.customPrice !== undefined && item.customPrice !== null && Number(item.customPrice) < mrp && Number(item.customPrice) >= 0) {
    // Legacy price override compatibility
    unitDiscount = Math.max(0, mrp - Number(item.customPrice));
  } else if (item.price !== undefined && item.price !== null && Number(item.price) < mrp && Number(item.price) >= 0) {
    unitDiscount = Math.max(0, mrp - Number(item.price));
  }

  // Edge case: discount must never exceed allowable margin (cannot go below cost when cost is set)
  const maxAllowedDiscount = (cost > 0 && mrp >= cost) ? Math.max(0, mrp - cost) : mrp;
  unitDiscount = Math.min(maxAllowedDiscount, Math.max(0, unitDiscount));
  const finalUnitPrice = Math.max(0, mrp - unitDiscount);
  const lineTotal = finalUnitPrice * quantity;
  const totalDiscount = unitDiscount * quantity;
  const totalMrp = mrp * quantity;

  const normalizedType = unitDiscount > 0
    ? (isPercent ? "percent" : "flat")
    : "none";
  const normalizedVal = normalizedType === "percent"
    ? val
    : (val > 0 ? val : unitDiscount);

  return {
    ...item,
    mrp,
    unitMrp: mrp,
    cost,
    discountType: normalizedType,
    discountValue: normalizedVal,
    unitDiscount,
    discountAmount: unitDiscount, // Per unit discount in ₹
    finalUnitPrice,
    unitFinalPrice: finalUnitPrice,
    effectivePrice: finalUnitPrice,
    price: finalUnitPrice,
    quantity,
    qty: quantity,
    lineTotal,
    totalDiscount,
    lineDiscount: totalDiscount,
    totalMrp,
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
      unitDiscount: calc.unitDiscount,
      discountAmount: calc.unitDiscount,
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
    const cappedPercent = Math.min(100, normBillVal);
    manualBillDiscount = Math.round(subtotalAfterItemDiscount * (cappedPercent / 100));
  } else if (normBillType === "flat" || normBillType === "fixed") {
    manualBillDiscount = Math.min(normBillVal, subtotalAfterItemDiscount);
  }

  const billDiscountAmount = Math.min(subtotalAfterItemDiscount, manualBillDiscount + promoDiscount);
  const grandTotal = Math.max(0, subtotalAfterItemDiscount - billDiscountAmount);
  const totalOverallDiscount = itemDiscountTotal + billDiscountAmount;

  return {
    evaluatedItems: Array.isArray(evaluatedItems) ? evaluatedItems : [],
    items: Array.isArray(evaluatedItems) ? evaluatedItems : [],
    grossSubtotal,
    mrpTotal: grossSubtotal,
    subtotalMrp: grossSubtotal,
    itemDiscountTotal,
    totalItemDiscount: itemDiscountTotal,
    subtotal: subtotalAfterItemDiscount,
    subtotalAfterItemDiscount,
    billDiscountAmount,
    grandTotal,
    totalOverallDiscount,
    totalDiscount: totalOverallDiscount,
  };
}

/**
 * Format invoice sharing message for WhatsApp
 * @param {Object} invoice
 * @param {string} storeName
 * @returns {string}
 */
export function formatWhatsAppInvoice(invoice, storeName = "Malaabis Studio") {
  if (!invoice) return "";

  const totals = calculateBillPricing(
    invoice.items || [],
    invoice.discountType || "none",
    invoice.discountValue || invoice.discountAmount || 0,
    ""
  );

  const itemLines = (totals.items || []).map((it) => {
    const discLabel = formatDiscountLabel(it);
    const discPart = discLabel !== "—" ? ` [Disc: ${discLabel}]` : "";
    return `• ${it.name}${it.size ? ` (${it.size})` : ""} × ${it.quantity} @ ${formatINR(it.mrp)}${discPart} = ${formatINR(it.lineTotal)}`;
  }).join("\n");

  const summaryParts = [
    `MRP Total: ${formatINR(totals.mrpTotal)}`,
    totals.totalItemDiscount > 0 ? `Item Discount: -${formatINR(totals.totalItemDiscount)}` : null,
    totals.billDiscountAmount > 0 ? `Bill Discount: -${formatINR(totals.billDiscountAmount)}` : null,
    `💰 GRAND TOTAL: ${formatINR(totals.grandTotal)}`,
    `Payment: ${invoice.paymentMethod || "CASH"}`,
  ].filter(Boolean);

  return [
    `🛍️ *${storeName} — Invoice #${invoice.invoiceNumber || "N/A"}*`,
    `👤 Customer: ${invoice.customerName || "Walk-in Customer"}`,
    `\n*Items:*\n${itemLines}`,
    `\n*Summary:*\n${summaryParts.join("\n")}`,
    `\nThank you for shopping with ${storeName}! 🌟`,
  ].join("\n");
}
