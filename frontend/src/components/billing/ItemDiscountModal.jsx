import React, { useState, useEffect } from "react";
import { formatINR } from "../../utils/currency";
import { calculateItemPricing } from "../../utils/pricing";

export default function ItemDiscountModal({
  open,
  isOpen,
  item,
  onClose,
  onSave,
}) {
  const isVisible = Boolean(open || isOpen);
  const [size, setSize] = useState("Free Size");
  const [discountType, setDiscountType] = useState("none");
  const [discountValue, setDiscountValue] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (item) {
      setSize(item.size || "Free Size");
      setDiscountType(String(item.discountType || (item.discountValue ? "flat" : "none")).toLowerCase());
      setDiscountValue(item.discountValue !== undefined && item.discountValue !== null && item.discountValue !== 0 ? String(item.discountValue) : "");
      setNotes(item.notes || "");
    }
  }, [item]);

  if (!isVisible || !item) return null;

  const baseMrp = Number(item.mrp ?? item.originalPrice ?? item.price ?? 0);
  const previewPricing = calculateItemPricing({
    ...item,
    mrp: baseMrp,
    discountType,
    discountValue: Number(discountValue) || 0,
    quantity: item.quantity || 1,
  });

  const handleSave = (e) => {
    e.preventDefault();
    onSave({
      ...item,
      size,
      discountType,
      discountValue: Number(discountValue) || 0,
      discountAmount: previewPricing.totalDiscount,
      unitDiscount: previewPricing.unitDiscount,
      price: previewPricing.finalUnitPrice,
      customPrice: previewPricing.finalUnitPrice,
      effectivePrice: previewPricing.finalUnitPrice,
      finalUnitPrice: previewPricing.finalUnitPrice,
      lineTotal: previewPricing.lineTotal,
      notes,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-modal-pop">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-md bg-[#141414] border border-[#4d4635]/30 rounded-3xl overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.8)]">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-black/40">
          <div>
            <p className="text-[10px] uppercase font-bold tracking-[0.25em] text-secondary">
              Dress Customization
            </p>
            <h3 className="text-lg font-headline text-white mt-0.5 truncate max-w-xs">
              {item.name}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/15 flex items-center justify-center text-white/70 hover:text-white transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        {/* Body Form */}
        <form onSubmit={handleSave} className="p-6 space-y-5">
          {/* Dress Size Section */}
          <div>
            <label className="text-xs font-semibold text-secondary uppercase tracking-wider block mb-2">
              Dress Size
            </label>
            <div className="flex gap-1.5 flex-wrap mb-2">
              {["XS", "S", "M", "L", "XL", "XXL", "3XL", "Free Size"].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSize(s)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    size === s
                      ? "bg-primary text-black shadow-[0_0_12px_rgba(242,202,80,0.3)]"
                      : "bg-white/5 text-secondary hover:text-white border border-white/10"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={size}
              onChange={(e) => setSize(e.target.value)}
              placeholder="Or enter custom size (e.g. 38, Stitched XL)"
              className="w-full h-10 px-3.5 bg-black/50 border border-white/10 rounded-xl text-sm text-white placeholder-secondary/50 focus:border-primary/50 focus:outline-none"
            />
          </div>

          {/* Item Discount Section */}
          <div className="pt-2 border-t border-white/10">
            <label className="text-xs font-semibold text-secondary uppercase tracking-wider block mb-2">
              Item-Level Discount
            </label>
            <div className="grid grid-cols-3 gap-2 mb-3">
              {[
                { type: "none", label: "No Discount" },
                { type: "flat", label: "Flat ₹ Off" },
                { type: "percent", label: "% Percent" },
              ].map((m) => (
                <button
                  key={m.type}
                  type="button"
                  onClick={() => setDiscountType(m.type)}
                  className={`h-9 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                    discountType === m.type
                      ? "bg-primary text-black shadow-[0_0_12px_rgba(242,202,80,0.3)]"
                      : "bg-white/5 text-secondary hover:text-white border border-white/10"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {discountType !== "none" && (
              <div>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-secondary font-bold">
                    {discountType === "flat" ? "₹" : "%"}
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    placeholder={discountType === "flat" ? "Discount amount in ₹" : "Discount percentage"}
                    className="w-full h-11 pl-8 pr-4 bg-black/50 border border-white/15 rounded-xl text-white font-medium text-sm focus:border-primary/50 focus:outline-none"
                    autoFocus
                  />
                </div>
              </div>
            )}
          </div>

          {/* Live Price Summary Box */}
          <div className="bg-black/40 border border-white/10 rounded-2xl p-4 space-y-2">
            <div className="flex justify-between text-xs text-secondary">
              <span>Original Price</span>
              <span className="font-semibold text-white/80">{formatINR(previewPricing.mrp)}</span>
            </div>
            <div className="flex justify-between text-xs text-emerald-400">
              <span>Item Discount</span>
              <span className="font-semibold">
                {previewPricing.unitDiscount > 0 ? `-${formatINR(previewPricing.unitDiscount)}` : "₹0"}
              </span>
            </div>
            <div className="flex justify-between text-sm font-bold text-primary pt-2 border-t border-white/10">
              <span>Final Price / Dress</span>
              <span className="font-headline text-base">{formatINR(previewPricing.finalUnitPrice)}</span>
            </div>
            <div className="flex justify-between text-xs text-secondary/70 pt-1">
              <span>Line Total ({item.quantity} qty)</span>
              <span>{formatINR(previewPricing.lineTotal)}</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl border border-white/10 text-secondary hover:text-white hover:border-white/25 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 h-11 rounded-xl bg-primary hover:bg-primary/90 text-black font-bold text-xs uppercase tracking-wider shadow-[0_0_20px_rgba(242,202,80,0.3)] transition-all cursor-pointer"
            >
              Apply to Dress
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
