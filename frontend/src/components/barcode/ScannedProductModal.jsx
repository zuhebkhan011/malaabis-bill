import React, { useState, useEffect, useRef } from "react";
import { formatINR } from "../../utils/currency";
import ProductImage from "../ProductImage";
import { calculateItemPricing, validateItemPriceAndDiscount } from "../../utils/pricing";

export default function ScannedProductModal({
  open,
  isOpen,
  product,
  scannedCode,
  notFound,
  errorMessage,
  onClose,
  onAddToCart,
}) {
  const isVisible = Boolean(open || isOpen);
  const [quantity, setQuantity] = useState(1);
  const [selectedSize, setSelectedSize] = useState("");
  const [sellingPriceInput, setSellingPriceInput] = useState("");
  const [discountType, setDiscountType] = useState("none");
  const [discountValue, setDiscountValue] = useState("");
  const addButtonRef = useRef(null);

  const catalogPrice = Number(product?.price ?? product?.mrp ?? 0);
  const cost = Number(product?.purchasePrice ?? product?.cost ?? 0);
  const stock = Number(product?.stock ?? 0);

  useEffect(() => {
    if (product) {
      setSelectedSize(product.size || "Free Size");
      setQuantity(1);
      setSellingPriceInput(catalogPrice > 0 ? String(catalogPrice) : "");

      const rawDiscType = String(product.discountType || "none").toLowerCase();
      const initialType = rawDiscType === "percent" || rawDiscType === "percentage"
        ? "percent"
        : (rawDiscType === "flat" || rawDiscType === "fixed" || Number(product.discount || 0) > 0 ? "flat" : "none");
      
      setDiscountType(initialType);
      const initialVal = product.discountValue ?? product.discount;
      setDiscountValue(initialVal !== undefined && initialVal !== null && initialVal !== 0 ? String(initialVal) : "");
    }
  }, [product, isVisible]);

  // Autofocus the ADD TO INVOICE button when opened and valid
  useEffect(() => {
    if (isVisible && !notFound && product) {
      const timer = setTimeout(() => {
        addButtonRef.current?.focus();
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [isVisible, notFound, product]);

  if (!isVisible) return null;

  const currentSize = selectedSize || product?.size || "Free Size";
  const numSellingPrice = Number(sellingPriceInput);
  const isPriceEdited = !isNaN(numSellingPrice) && sellingPriceInput !== "" && numSellingPrice !== catalogPrice;

  // Real-time validation using shared pricing engine
  const validation = validateItemPriceAndDiscount({
    mrp: sellingPriceInput,
    cost,
    discountType,
    discountValue,
  });

  // Calculate line pricing using shared pricing util
  const pricing = calculateItemPricing({
    mrp: !isNaN(numSellingPrice) && numSellingPrice > 0 ? numSellingPrice : catalogPrice,
    cost,
    discountType,
    discountValue: Number(discountValue) || 0,
    quantity,
  });

  const finalUnitPrice = pricing.finalUnitPrice;
  const lineTotal = pricing.lineTotal;
  const unitDiscount = pricing.unitDiscount;
  const isAddDisabled = !validation.isValid || stock <= 0;

  const handleAdd = () => {
    if (!product || notFound || isAddDisabled) return;
    const targetQty = Number(quantity) > 0 ? Number(quantity) : 1;
    const targetSize = currentSize || product.size || "Free Size";

    const itemData = {
      ...product,
      mrp: numSellingPrice,
      originalPrice: numSellingPrice,
      cost,
      price: finalUnitPrice,
      finalUnitPrice,
      customPrice: finalUnitPrice,
      discountType: pricing.discountType,
      discountValue: Number(discountValue) || 0,
      discountAmount: unitDiscount,
      unitDiscount,
      lineDiscount: pricing.totalDiscount,
      lineTotal,
      quantity: targetQty,
      size: targetSize,
    };

    onAddToCart(itemData, targetQty, targetSize);
    onClose();
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isAddDisabled) {
        handleAdd();
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-modal-pop"
      onKeyDown={handleKeyDown}
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-lg max-h-[92vh] flex flex-col bg-[#141414] border border-[#4d4635]/30 rounded-3xl overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.8)]">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-black/40 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-primary text-2xl">
              {notFound ? "error" : "barcode_scanner"}
            </span>
            <div>
              <p className="text-[10px] uppercase font-bold tracking-[0.25em] text-secondary">
                Barcode scan result
              </p>
              <h3 className="text-lg font-headline text-white mt-0.5">
                {notFound ? "Product Not Found" : "Scanned Product Details"}
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/15 flex items-center justify-center text-white/70 hover:text-white transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {notFound ? (
            <div className="text-center py-8">
              <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/30 text-red-400 flex items-center justify-center mx-auto mb-4">
                <span className="material-symbols-outlined text-3xl">search_off</span>
              </div>
              <h4 className="text-white font-headline text-xl">No Product Matched</h4>
              <p className="text-secondary text-sm mt-2 max-w-xs mx-auto">
                {errorMessage || `No catalog record found for scanned barcode / SKU:`}
              </p>
              <div className="mt-3 inline-block px-3 py-1.5 rounded-lg bg-black/60 border border-white/10 font-mono text-sm text-primary">
                {scannedCode || "UNKNOWN"}
              </div>
              <p className="text-xs text-secondary/70 mt-4">
                Verify that the product exists in the catalog or add it in Inventory.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Top product card with image & badge */}
              <div className="flex gap-4 items-center bg-black/40 border border-white/5 p-3.5 rounded-2xl">
                <div className="w-20 h-20 rounded-xl overflow-hidden bg-surface-container-high shrink-0 border border-white/10">
                  <ProductImage
                    src={product.imageUrl || product.images?.[0]}
                    alt={product.name}
                    productName={product.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20">
                      {product.category || "UNSTITCHED"}
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-white/5 text-secondary border border-white/10">
                      Size: {currentSize}
                    </span>
                  </div>
                  <h4 className="font-headline text-lg text-white mt-1 leading-snug truncate">
                    {product.name}
                  </h4>
                  <p className="text-xs text-secondary/80 font-mono mt-0.5">
                    SKU: {product.sku || "N/A"} · BC: {product.barcode || scannedCode || "N/A"}
                  </p>
                </div>
              </div>

              {/* Complete Product Details Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-black/30 border border-white/5 p-3 rounded-xl flex flex-col justify-between">
                  <span className="text-[10px] text-secondary font-semibold uppercase tracking-wider block">Dress Size</span>
                  <span className="text-base font-bold text-white mt-1 block">{currentSize}</span>
                </div>
                
                <div className="bg-black/30 border border-white/5 p-3 rounded-xl flex flex-col justify-between">
                  <span className="text-[10px] text-secondary font-semibold uppercase tracking-wider block">Available Stock</span>
                  <span className={`text-base font-bold mt-1 block ${stock > 0 ? "text-emerald-400" : "text-red-400"}`}>
                    {stock > 0 ? `${stock} in stock` : "Out of stock"}
                  </span>
                </div>

                {/* Product Cost - consistent font */}
                <div className="bg-black/30 border border-white/5 p-3 rounded-xl flex flex-col justify-between">
                  <span className="text-[10px] text-secondary font-semibold uppercase tracking-wider block">Product Cost</span>
                  <span className="text-base font-bold text-secondary mt-1 block">{formatINR(cost)}</span>
                </div>

                {/* Editable Selling Price Card - consistent font */}
                <div
                  className={`p-3 rounded-xl flex flex-col justify-between transition-all ${
                    validation.priceError
                      ? "bg-red-500/10 border border-red-500/50"
                      : "bg-black/30 border border-white/5"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-primary font-semibold uppercase tracking-wider">Selling Price</span>
                    {isPriceEdited && (
                      <span className="px-1.5 py-0.5 rounded text-[8px] uppercase tracking-wider font-extrabold bg-[#f2ca50]/15 text-[#f2ca50] border border-[#f2ca50]/30">
                        Edited
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 mt-1">
                    <span className="text-sm font-bold text-primary">₹</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={sellingPriceInput}
                      onChange={(e) => setSellingPriceInput(e.target.value)}
                      className={`w-full bg-transparent font-bold text-base text-primary focus:outline-none ${
                        validation.priceError ? "text-red-400" : ""
                      }`}
                      placeholder="0"
                    />
                  </div>
                  {isPriceEdited && (
                    <button
                      type="button"
                      onClick={() => setSellingPriceInput(String(catalogPrice))}
                      className="text-[10px] text-secondary hover:text-white underline mt-1 text-left cursor-pointer"
                    >
                      Reset ({formatINR(catalogPrice)})
                    </button>
                  )}
                </div>
              </div>

              {/* Price validation error banner */}
              {validation.priceError && (
                <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-semibold flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-sm shrink-0">error</span>
                  <span>{validation.priceError}</span>
                </div>
              )}

              {/* Discount Row Section */}
              <div className="bg-black/30 border border-white/5 p-3.5 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-1">
                  <label className="text-xs font-semibold text-secondary uppercase tracking-wider">
                    Discount Option
                  </label>
                  <span className="text-[11px] text-secondary">
                    {validation.maxAllowedDiscount > 0 ? (
                      <>Max discount: <strong className="text-on-surface">{formatINR(validation.maxAllowedDiscount)}</strong> ({validation.maxPercentDiscount}%)</>
                    ) : (
                      <span className="text-amber-400">Max discount allowed: ₹0 (price = cost)</span>
                    )}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={discountType}
                    onChange={(e) => {
                      setDiscountType(e.target.value);
                      setDiscountValue("");
                    }}
                    className="bg-[#1c1c1c] text-on-surface border border-[#4d4635]/35 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:border-primary cursor-pointer shrink-0"
                  >
                    <option value="none">No Discount</option>
                    <option value="flat">Flat ₹</option>
                    <option value="percent">% Off</option>
                  </select>

                  {discountType !== "none" && (
                    <div className="flex-1 relative">
                      <input
                        type="number"
                        min="0"
                        placeholder={discountType === "percent" ? "Discount % (0-100)" : "Discount ₹ amount"}
                        value={discountValue}
                        onChange={(e) => setDiscountValue(e.target.value)}
                        className={`w-full bg-[#1c1c1c] text-on-surface border rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none ${
                          validation.discountError
                            ? "border-red-500 bg-red-500/10 text-red-300 focus:border-red-500"
                            : "border-[#4d4635]/35 focus:border-primary"
                        }`}
                      />
                    </div>
                  )}
                </div>

                {validation.discountError && (
                  <p className="text-[11px] text-red-400 font-medium flex items-center gap-1">
                    <span className="material-symbols-outlined text-xs shrink-0">error</span>
                    <span>{validation.discountError}</span>
                  </p>
                )}

                {/* Live Preview Line */}
                <div className="flex items-center justify-between text-xs pt-1.5 border-t border-white/5">
                  <span className="text-secondary">
                    Final unit: <strong className="text-primary font-bold text-sm">{formatINR(finalUnitPrice)}</strong>
                  </span>
                  {unitDiscount > 0 && (
                    <span className="text-emerald-400 font-semibold text-[11px]">
                      You save {formatINR(unitDiscount)}/unit
                    </span>
                  )}
                </div>
              </div>

              {/* Size Selector */}
              <div className="flex items-center justify-between gap-3 pt-1">
                <label className="text-xs font-semibold text-secondary uppercase tracking-wider shrink-0">
                  Select Size:
                </label>
                <div className="flex gap-1.5 flex-wrap justify-end">
                  {["XS", "S", "M", "L", "XL", "XXL", "Free Size"].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSelectedSize(s)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        currentSize === s
                          ? "bg-primary text-black shadow-[0_0_10px_rgba(242,202,80,0.3)]"
                          : "bg-white/5 text-secondary hover:text-white border border-white/10"
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quantity selector */}
              <div className="flex items-center justify-between gap-4 pt-1">
                <span className="text-xs font-semibold text-secondary uppercase tracking-wider">
                  Quantity:
                </span>
                <div className="flex items-center gap-2 bg-black/50 border border-white/10 rounded-xl p-1">
                  <button
                    type="button"
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    disabled={quantity <= 1}
                    className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-30 text-white flex items-center justify-center cursor-pointer"
                  >
                    -
                  </button>
                  <span className="w-8 text-center text-sm font-bold text-white">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity(stock > 0 ? Math.min(stock, quantity + 1) : quantity + 1)}
                    disabled={stock > 0 && quantity >= stock}
                    className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-30 text-white flex items-center justify-center cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer Actions */}
        <div className="p-4 sm:p-5 border-t border-white/10 bg-black/60 flex gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-11 rounded-xl border border-white/10 text-secondary hover:text-white hover:border-white/25 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
          >
            {notFound ? "Close" : "Cancel"}
          </button>
          {!notFound && (
            <button
              ref={addButtonRef}
              type="button"
              onClick={handleAdd}
              disabled={isAddDisabled}
              className="flex-2 h-11 rounded-xl bg-primary hover:bg-primary/90 text-black font-bold text-xs uppercase tracking-wider shadow-[0_0_20px_rgba(242,202,80,0.3)] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-base">add_shopping_cart</span>
              Add to Invoice ({formatINR(lineTotal)})
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
