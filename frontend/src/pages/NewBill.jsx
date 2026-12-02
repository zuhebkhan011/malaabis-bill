import React, { useEffect, useMemo, useState } from "react";
import { createBill, updateBill } from "../services/billingApi";
import * as offline from "../services/offlineService";
import BarcodeScanner from "../components/barcode/BarcodeScanner";
import UpiPaymentModal from "../components/payments/UpiPaymentModal";
import InvoicePreviewModal from "../components/invoice/InvoicePreviewModal";
import PriceOverrideModal from "../components/billing/PriceOverrideModal";
import CountryPhoneInput from "../components/billing/CountryPhoneInput";
import { formatINR } from "../utils/currency";
import ProductImage from "../components/ProductImage";
import ScannedProductModal from "../components/barcode/ScannedProductModal";
import ItemDiscountModal from "../components/billing/ItemDiscountModal";
import { calculateBillPricing, calculateItemPricing, formatWhatsAppInvoice } from "../utils/pricing";
import { getProductByBarcode } from "../services/productApi";
import { shareWhatsAppMessage } from "../utils/platformActions";

const PAYMENT_METHODS = ["CASH", "UPI", "CARD"];

export default function NewBill({ products = [], invoices = [], onCheckout, editBill, onCancelEdit }) {
  const safeProducts = Array.isArray(products) ? products : [];
  const safeInvoices = Array.isArray(invoices) ? invoices : [];
  const [cart, setCart] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerMobile, setCustomerMobile] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [discountMode, setDiscountMode] = useState("NONE");
  const [discountValue, setDiscountValue] = useState("");
  const [discountCode, setDiscountCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scanFeedback, setScanFeedback] = useState("");
  const [isUpiModalOpen, setIsUpiModalOpen] = useState(false);
  const [upiPaid, setUpiPaid] = useState(false);
  const [savedInvoice, setSavedInvoice] = useState(null);
  const [isInvoicePreviewOpen, setIsInvoicePreviewOpen] = useState(false);
  
  // Barcode scanned product popup state
  const [scannedProduct, setScannedProduct] = useState(null);
  const [scannedBarcodeText, setScannedBarcodeText] = useState("");
  const [isScannedProductOpen, setIsScannedProductOpen] = useState(false);

  // Item discount modal state
  const [discountModalItem, setDiscountModalItem] = useState(null);
  const [isDiscountModalOpen, setIsDiscountModalOpen] = useState(false);

  // Price override
  const [priceOverrideItem, setPriceOverrideItem] = useState(null);
  const [isPriceOverrideOpen, setIsPriceOverrideOpen] = useState(false);

  // Manual item states
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualSize, setManualSize] = useState("Free Size");
  const [manualQty, setManualQty] = useState("1");
  const [manualPrice, setManualPrice] = useState("");
  const [manualDiscountType, setManualDiscountType] = useState("NONE");
  const [manualDiscountValue, setManualDiscountValue] = useState("");
  const [manualNotes, setManualNotes] = useState("");

  const [productsTab, setProductsTab] = useState("ALL");
  const [selectedCategory, setSelectedCategory] = useState("ALL");

  useEffect(() => {
    if (editBill) {
      setCustomerName(editBill.customerName || "");
      setCustomerMobile(editBill.customerMobile || "");
      setPaymentMethod(editBill.paymentMethod || "CASH");
      setDiscountMode(editBill.discountType ? editBill.discountType.toUpperCase() : "NONE");
      setDiscountValue(editBill.discountValue ? String(editBill.discountValue) : "");
      
      const loadedCart = (editBill.items || []).map((item) => {
        const dressSize = item.size || "Free Size";
        const prodId = item.product?._id || item.product || item._id;
        return {
          _id: prodId,
          cartItemId: `${prodId}-${dressSize}`,
          name: item.name,
          size: dressSize,
          mrp: item.mrp || item.originalPrice || item.price,
          cost: item.cost || 0,
          originalPrice: item.originalPrice || item.price,
          price: item.price,
          customPrice: item.customPrice ?? item.price,
          quantity: item.quantity,
          isManual: item.isManual || false,
          notes: item.notes || "",
          discountType: (item.discountType || "none").toUpperCase(),
          discountValue: item.discountValue || 0,
          discountAmount: item.discountAmount || 0,
          sku: item.sku || "",
          barcode: item.barcode || "",
        };
      });
      setCart(loadedCart);
    }
  }, [editBill]);

  const categories = useMemo(() => {
    if (!safeProducts || !Array.isArray(safeProducts)) return ["ALL"];
    const set = new Set(safeProducts.map((p) => p?.category).filter(Boolean));
    return ["ALL", ...Array.from(set)];
  }, [safeProducts]);

  const searchResults = useMemo(() => {
    if (!searchQuery || !safeProducts || !Array.isArray(safeProducts)) {
      return [];
    }
    const query = String(searchQuery).trim().toLowerCase();
    if (!query) {
      return [];
    }
    return safeProducts.filter((p) => {
      if (!p) return false;
      const matchesCategory =
        selectedCategory === "ALL" || p.category === selectedCategory;

      const nameStr = p.name ? String(p.name).toLowerCase() : "";
      const skuStr = p.sku ? String(p.sku).toLowerCase() : "";
      const barcodeStr = p.barcode ? String(p.barcode).toLowerCase() : "";

      const matchesSearch =
        nameStr.includes(query) ||
        skuStr.includes(query) ||
        barcodeStr.includes(query);

      return matchesCategory && matchesSearch;
    });
  }, [safeProducts, selectedCategory, searchQuery]);

  const filteredProducts = Array.isArray(searchResults) ? searchResults : [];

  useEffect(() => {
    if (paymentMethod === "UPI") {
      setIsUpiModalOpen(true);
      setUpiPaid(false);
    } else {
      setIsUpiModalOpen(false);
      setUpiPaid(false);
    }
  }, [paymentMethod]);

  const addToCart = (product, selectedQty = 1, selectedSize = null) => {
    if (!product) return;
    const stock = Number(product.stock ?? 0);
    if (stock <= 0) {
      alert("Product is out of stock!");
      return;
    }
    const qtyToAdd = Number(selectedQty) > 0 ? Number(selectedQty) : 1;
    const dressSize = selectedSize || product.size || "Free Size";
    const prodId = product._id || `temp-${Date.now()}`;
    const cartItemId = `${prodId}-${dressSize}`;

    setCart((prevCart) => {
      const currentCart = Array.isArray(prevCart) ? prevCart : [];
      const existing = currentCart.find(
        (item) => (item.cartItemId || `${item._id}-${item.size || "Free Size"}`) === cartItemId
      );

      const rawDiscType = String(product.discountType || "none").toUpperCase();
      const normDiscType = rawDiscType === "FLAT" || rawDiscType === "FIXED"
        ? "FLAT"
        : (rawDiscType === "PERCENT" || rawDiscType === "PERCENTAGE" ? "PERCENT" : "NONE");

      const discountVal = product.discountValue !== undefined && product.discountValue !== null && product.discountValue !== ""
        ? Number(product.discountValue)
        : Number(product.discount || 0);

      const mrp = Number(product.mrp ?? product.originalPrice ?? product.price ?? 0);
      const originalPrice = mrp;
      const cost = Number(product.cost ?? product.purchasePrice ?? 0);
      const unitDiscount = Number(product.unitDiscount ?? product.discountAmount ?? 0);
      const finalUnitPrice = Number(product.finalUnitPrice ?? (mrp - unitDiscount));

      if (existing) {
        if (existing.quantity + qtyToAdd > stock) {
          alert(`Cannot add more. Available stock is ${stock}!`);
          return currentCart;
        }
        return currentCart.map((item) => {
          if ((item.cartItemId || `${item._id}-${item.size || "Free Size"}`) === cartItemId) {
            const newQty = item.quantity + qtyToAdd;
            const updatedMrp = product.mrp !== undefined ? mrp : item.mrp;
            const updatedDiscType = product.discountType !== undefined ? normDiscType : item.discountType;
            const updatedDiscVal = product.discountValue !== undefined ? discountVal : item.discountValue;
            const updatedUnitDisc = product.unitDiscount !== undefined ? unitDiscount : item.unitDiscount;
            const updatedFinalPrice = product.finalUnitPrice !== undefined ? finalUnitPrice : (item.finalUnitPrice || item.price);
            return {
              ...item,
              quantity: newQty,
              mrp: updatedMrp,
              discountType: updatedDiscType,
              discountValue: updatedDiscVal > 0 ? updatedDiscVal : "",
              discountAmount: updatedUnitDisc,
              unitDiscount: updatedUnitDisc,
              price: updatedFinalPrice,
              customPrice: updatedFinalPrice,
              effectivePrice: updatedFinalPrice,
              finalUnitPrice: updatedFinalPrice,
              lineTotal: updatedFinalPrice * newQty,
            };
          }
          return item;
        });
      }

      const newItem = {
        ...product,
        _id: prodId,
        cartItemId,
        size: dressSize,
        mrp,
        cost,
        originalPrice,
        price: finalUnitPrice,
        customPrice: finalUnitPrice,
        effectivePrice: finalUnitPrice,
        finalUnitPrice,
        quantity: qtyToAdd,
        discountType: normDiscType,
        discountValue: discountVal > 0 ? discountVal : "",
        discountAmount: unitDiscount,
        unitDiscount,
        lineDiscount: unitDiscount * qtyToAdd,
        lineTotal: Number(product.lineTotal ?? (finalUnitPrice * qtyToAdd)),
        sku: product.sku || "",
        barcode: product.barcode || "",
      };

      return [...currentCart, newItem];
    });

    setSearchQuery("");
  };

  const handleBarcodeScan = async (barcode) => {
    const rawBarcode = String(barcode || "").trim();
    if (!rawBarcode) return;

    // 0. Detect and parse QR Code JSON payload (e.g. {"invoiceNo":"MS-M1ABC-1234", ...})
    let cleanCode = rawBarcode;
    if (cleanCode.startsWith("{") && cleanCode.endsWith("}")) {
      try {
        const parsed = JSON.parse(cleanCode);
        cleanCode = String(parsed.invoiceNo || parsed.invoiceNumber || parsed.id || parsed.sku || parsed.barcode || cleanCode).trim();
      } catch (_) {}
    }

    const normalizedBarcode = cleanCode.toUpperCase();
    const strippedCode = normalizedBarcode.replace(/^[#\s]+|[#\s]+$/g, "");

    // Safe comparison helper for exact and stripped matching
    const isBarcodeMatch = (target) => {
      if (!target) return false;
      const str = String(target).trim().toUpperCase();
      const stripped = str.replace(/^[#\s]+|[#\s]+$/g, "");
      return str === normalizedBarcode || stripped === strippedCode || str === cleanCode.toUpperCase();
    };

    // 1. Check if scanned barcode matches a product in local state
    let matchedProduct = (products || []).find(
      (product) => isBarcodeMatch(product.barcode) || isBarcodeMatch(product.sku) || isBarcodeMatch(product._id)
    );

    // 2. Fallback: Query backend API for product by barcode or SKU
    if (!matchedProduct) {
      try {
        const remoteProd = await getProductByBarcode(strippedCode || cleanCode);
        if (remoteProd && remoteProd._id) {
          matchedProduct = remoteProd;
        }
      } catch (err) {
        console.warn("Product lookup by barcode API failed:", err);
      }
    }

    // If matched a product: Open ScannedProductModal showing ALL complete details
    if (matchedProduct) {
      setScannedProduct(matchedProduct);
      setScannedBarcodeText(cleanCode);
      setIsScannedProductOpen(true);
      setIsScannerOpen(false);
      setScanFeedback(`Identified: ${matchedProduct.name} (${matchedProduct.size || "Free Size"})`);
      return;
    }

    // 3. Check if scanned barcode matches a Bill / Invoice Number, Client ID, or Item SKU
    const matchedInvoice = (invoices || []).find((inv) => {
      const invNum = String(inv.invoiceNumber || "").replace(/^#/, "").trim().toUpperCase();
      const invId = String(inv._id || "").trim().toUpperCase();
      const invClientId = String(inv.clientId || "").trim().toUpperCase();
      return (
        invNum === strippedCode ||
        invNum === normalizedBarcode ||
        invId === strippedCode ||
        invClientId === strippedCode
      );
    });

    if (matchedInvoice) {
      setSavedInvoice(matchedInvoice);
      setIsInvoicePreviewOpen(true);
      setIsScannerOpen(false);
      setScanFeedback(`Opened Invoice #${matchedInvoice.invoiceNumber}`);
      return;
    }

    // 4. Fallback: Query backend API for Bill lookup
    try {
      const { getBillById } = await import("../services/billingApi");
      const remoteBill = await getBillById(strippedCode || cleanCode);
      if (remoteBill && remoteBill._id) {
        setSavedInvoice(remoteBill);
        setIsInvoicePreviewOpen(true);
        setIsScannerOpen(false);
        setScanFeedback(`Opened Invoice #${remoteBill.invoiceNumber}`);
        return;
      }
    } catch (_) {}

    // Product not found: Open modal in "Product not found" state without crashing
    setScannedProduct(null);
    setScannedBarcodeText(cleanCode);
    setIsScannedProductOpen(true);
    setIsScannerOpen(false);
    setScanFeedback(`Product not found for barcode: ${cleanCode}`);
  };

  const updateQuantity = (cartItemIdOrId, delta) => {
    const item = cart.find(
      (i) => (i.cartItemId || i._id) === cartItemIdOrId || i._id === cartItemIdOrId
    );
    if (!item) return;
    const targetKey = item.cartItemId || item._id;
    const newQty = item.quantity + delta;
    if (newQty <= 0) {
      setCart(cart.filter((i) => (i.cartItemId || i._id) !== targetKey));
      return;
    }
    const originalProduct = products.find((p) => p._id === item._id);
    if (originalProduct && newQty > originalProduct.stock) {
      alert("Insufficient stock!");
      return;
    }
    setCart(
      cart.map((i) =>
        (i.cartItemId || i._id) === targetKey ? { ...i, quantity: newQty } : i
      )
    );
  };

  const removeFromCart = (cartItemIdOrId) => {
    setCart(
      cart.filter(
        (i) => (i.cartItemId || i._id) !== cartItemIdOrId && i._id !== cartItemIdOrId
      )
    );
  };

  // Open price override modal for a cart item
  const openPriceOverride = (item) => {
    setPriceOverrideItem(item);
    setIsPriceOverrideOpen(true);
  };

  const handlePriceOverrideSave = ({ customPrice, priceReason }) => {
    const targetKey = priceOverrideItem.cartItemId || priceOverrideItem._id;
    setCart(
      cart.map((item) =>
        (item.cartItemId || item._id) === targetKey
          ? { ...item, customPrice, priceReason }
          : item
      )
    );
    setIsPriceOverrideOpen(false);
    setPriceOverrideItem(null);
  };

  // Open item discount & size modal
  const openItemDiscount = (item) => {
    setDiscountModalItem(item);
    setIsDiscountModalOpen(true);
  };

  // Unified bill-level calculation
  const safeCart = Array.isArray(cart) ? cart : [];

  const billPricing = useMemo(() => {
    return calculateBillPricing(safeCart, discountMode, discountValue, discountCode);
  }, [safeCart, discountMode, discountValue, discountCode]);

  const pricedCartItems = useMemo(() => {
    if (billPricing && Array.isArray(billPricing.items)) {
      return billPricing.items;
    }
    if (billPricing && Array.isArray(billPricing.evaluatedItems)) {
      return billPricing.evaluatedItems;
    }
    return safeCart;
  }, [billPricing, safeCart]);

  const {
    grossSubtotal = 0,
    totalItemDiscount = 0,
    subtotalAfterItemDiscount = 0,
    billDiscountAmount = 0,
    grandTotal = 0,
  } = billPricing || {};

  const subtotal = grossSubtotal;
  const discountAmount = billDiscountAmount;
  const total = grandTotal;
  const cashReceivedAmount = total;
  const cashChange = 0;
  const isPaymentReady = paymentMethod !== "UPI" || upiPaid;

  const handleCreateInvoice = async () => {
    if (!safeCart || safeCart.length === 0) {
      alert("Your cart is empty!");
      return;
    }
    if (paymentMethod === "UPI" && !upiPaid) {
      setSubmitError("Complete the UPI payment first.");
      setIsUpiModalOpen(true);
      return;
    }

    setIsSubmitting(true);
    setSubmitError("");

    try {
      const billPayload = {
        clientId: editBill?.clientId || `client-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        customerName: customerName || "Walk-in Customer",
        customerMobile: customerMobile || "N/A",
        items: (pricedCartItems || []).map((item) => {
          const itemMrp = Number(item.mrp || item.originalPrice || item.price || 0);
          const finalUnitPrice = Number(item.finalUnitPrice ?? item.effectivePrice ?? item.price ?? itemMrp);
          const qty = Math.max(1, Number(item.quantity) || 1);
          const unitDiscount = Number(item.unitDiscount ?? Math.max(0, itemMrp - finalUnitPrice));
          const lineTotal = Number(item.lineTotal ?? (finalUnitPrice * qty));
          const lineDiscount = Number(item.lineDiscount ?? item.totalDiscount ?? (unitDiscount * qty));

          return {
            product: item.isManual ? undefined : item._id,
            name: item.name,
            size: item.size || "Free Size",
            mrp: itemMrp,
            cost: item.cost || item.purchasePrice || 0,
            originalPrice: itemMrp,
            price: finalUnitPrice,
            finalUnitPrice: finalUnitPrice,
            customPrice: finalUnitPrice,
            priceReason: item.priceReason || "",
            sku: item.sku || "",
            barcode: item.barcode || "",
            quantity: qty,
            discountType: (item.discountType || (unitDiscount > 0 ? "flat" : "none")).toLowerCase(),
            discountValue: Number(item.discountValue) || (unitDiscount > 0 ? unitDiscount : 0),
            discountAmount: unitDiscount,
            unitDiscount: unitDiscount,
            lineDiscount: lineDiscount,
            lineTotal: lineTotal,
            isManual: !!item.isManual,
            notes: item.notes || ""
          };
        }),
        mrpTotal: grossSubtotal,
        subtotal: grossSubtotal,
        totalItemDiscount,
        gstRate: 0,
        gstAmount: 0,
        discountType:
          discountCode.toUpperCase() === "MALAABIS10"
            ? "percent"
            : discountMode === "FLAT"
            ? "flat"
            : discountMode === "PERCENT"
            ? "percent"
            : "none",
        discountValue:
          discountCode.toUpperCase() === "MALAABIS10"
            ? 10
            : Number(discountValue) || 0,
        discountAmount: billDiscountAmount,
        total: grandTotal,
        paymentMethod,
        cashReceived: paymentMethod === "CASH" ? cashReceivedAmount : 0,
        cashChange,
      };

      let savedBill = null;
      if (editBill) {
        const isOfflineDraft = editBill.offline || String(editBill._id).startsWith("LOCAL-") || String(editBill._id).startsWith("client-");
        if (isOfflineDraft) {
          const updatedBill = {
            ...editBill,
            ...billPayload,
            _id: editBill._id,
            invoiceNumber: editBill.invoiceNumber,
            createdAt: editBill.createdAt,
            offline: true,
          };
          await offline.saveInvoiceLocally(updatedBill);
          await offline.updateQueuedBill(editBill._id, billPayload);
          savedBill = updatedBill;
          await onCheckout?.(savedBill);
        } else {
          // Real cloud bill edit
          if (typeof navigator !== "undefined" && !navigator.onLine) {
            const updatedBill = {
              ...editBill,
              ...billPayload,
              revisions: [
                ...(editBill.revisions || []),
                {
                  originalAmount: editBill.total,
                  updatedAmount: billPayload.total,
                  user: "admin",
                  date: new Date().toISOString(),
                  changesMade: ["Edited offline"]
                }
              ]
            };
            await offline.saveInvoiceLocally(updatedBill);
            await offline.queueBillUpdate(editBill._id, billPayload);
            savedBill = updatedBill;
            await onCheckout?.(savedBill);
          } else {
            try {
              savedBill = await updateBill(editBill._id, {
                ...billPayload,
                user: "admin"
              });
              await onCheckout?.(savedBill);
            } catch (onlineError) {
              console.warn("Online invoice edit failed, saving locally and queueing:", onlineError);
              const updatedBill = {
                ...editBill,
                ...billPayload,
                revisions: [
                  ...(editBill.revisions || []),
                  {
                    originalAmount: editBill.total,
                    updatedAmount: billPayload.total,
                    user: "admin",
                    date: new Date().toISOString(),
                    changesMade: ["Edited offline (API failed)"]
                  }
                ]
              };
              await offline.saveInvoiceLocally(updatedBill);
              await offline.queueBillUpdate(editBill._id, billPayload);
              savedBill = updatedBill;
              onCheckout?.(savedBill);
            }
          }
        }
        if (onCancelEdit) {
          onCancelEdit();
          setIsSubmitting(false);
          return;
        }
      } else {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          const queued = await offline.queueBill(billPayload);
          savedBill = {
            ...billPayload,
            _id: queued.id,
            invoiceNumber: `LOCAL-${queued.id}`,
            createdAt: new Date().toISOString(),
            offline: true,
          };
          onCheckout?.(savedBill);
        } else {
          try {
            savedBill = await createBill(billPayload);
            onCheckout?.(savedBill);
          } catch (onlineError) {
            console.warn("Online checkout failed, saving invoice offline locally:", onlineError);
            const queued = await offline.queueBill(billPayload, onlineError.message);
            savedBill = {
              ...billPayload,
              _id: queued.id,
              invoiceNumber: `LOCAL-${queued.id}`,
              createdAt: new Date().toISOString(),
              offline: true,
            };
            onCheckout?.(savedBill);
          }
        }
      }

      // ── Instant UI display: Open invoice preview immediately ──
      setSavedInvoice(savedBill);
      setIsInvoicePreviewOpen(true);
      setIsSubmitting(false);

      // Auto A5 PDF generation & cloud MongoDB save (scheduled in background idle)
      if (savedBill && savedBill._id && !savedBill.offline) {
        setTimeout(async () => {
          try {
            const { InvoicePDFService } = await import("../services/InvoicePDFService");
            const { uploadBillPDF } = await import("../services/billingApi");
            const pdfBase64 = await InvoicePDFService.generatePDFBase64(savedBill, "a5");
            await uploadBillPDF(savedBill._id, pdfBase64);
            console.log("A5 PDF generated & saved in MongoDB successfully!");
          } catch (err) {
            console.warn("Background auto PDF generation/upload failed:", err);
          }
        }, 1200);
      }

      setCart([]);
      setCustomerName("");
      setCustomerMobile("");
      setPaymentMethod("CASH");
      setDiscountMode("NONE");
      setDiscountValue("");
      setDiscountCode("");
      setSearchQuery("");
      setUpiPaid(false);
      setIsScannerOpen(false);
      setIsUpiModalOpen(false);
      setPriceOverrideItem(null);
      setIsPriceOverrideOpen(false);
      setManualName("");
      setManualQty("1");
      setManualPrice("");
      setManualDiscountType("NONE");
      setManualDiscountValue("");
      setManualNotes("");
      setIsManualModalOpen(false);
      setSubmitError("");
    } catch (error) {
      setSubmitError(error.message || "Failed to create invoice");
    } finally {
      setIsSubmitting(false);
    }
  };

  const shareInvoiceOnWhatsApp = () => {
    if (!savedInvoice) return;

    const message = formatWhatsAppInvoice(savedInvoice);
    shareWhatsAppMessage({
      mobile: savedInvoice.customerMobile || customerMobile || "",
      text: message,
    });
  };

  const printInvoice = async () => {
    if (savedInvoice) {
      try {
        const { InvoicePDFService } = await import("../services/InvoicePDFService");
        await InvoicePDFService.printInvoice(savedInvoice, "a5");
      } catch (_) {
        window.print();
      }
    } else {
      window.print();
    }
  };

  return (
    <div className="flex flex-col lg:flex-row min-h-[calc(100vh-140px)] md:min-h-[calc(100vh-80px)] mx-0 overflow-hidden animate-fade-in pb-24 md:pb-0">
      {/* Left Side: POS Cart & Search */}
      <section className="flex-1 flex flex-col h-full bg-[#131313] border-r border-[#4d4635]/10 overflow-hidden p-4 md:p-6">
        <div className="flex flex-col gap-4">
          <div className="flex justify-between items-center flex-wrap gap-2">
            <h1 className="font-headline text-2xl text-on-background">
              {editBill ? `Edit Invoice` : "New Sale"}
            </h1>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsManualModalOpen(true)}
                className="px-3.5 py-2 rounded-xl border border-primary/25 bg-primary/10 text-primary text-xs font-semibold uppercase tracking-wider hover:bg-primary/20 transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer h-10 shadow-[0_0_15px_rgba(212,175,55,0.1)]"
              >
                <span className="material-symbols-outlined text-sm font-bold">add_circle</span>
                Manual Item
              </button>
              {editBill && (
                <button
                  type="button"
                  onClick={onCancelEdit}
                  className="px-3.5 py-2 rounded-xl border border-error/25 bg-error/10 text-error text-xs font-semibold uppercase tracking-wider hover:bg-error/20 transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer h-10"
                >
                  <span className="material-symbols-outlined text-sm font-bold">cancel</span>
                  Cancel
                </button>
              )}
            </div>
          </div>

          {/* Customer Input Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="relative group">
              <label className="absolute -top-2 left-3 bg-[#131313] px-1 text-[9px] font-semibold tracking-wider text-outline uppercase group-focus-within:text-primary transition-colors z-10">
                Customer Name
              </label>
              <input
                className="w-full bg-[#1C1C1C] border border-[#4d4635]/35 rounded-lg px-4 py-2.5 text-on-surface focus:outline-none focus:border-primary text-sm h-11"
                placeholder="Walk-in Customer"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
            </div>

            {/* Country Code Phone Input */}
            <div className="relative group">
              <label className="absolute -top-2 left-3 bg-[#131313] px-1 text-[9px] font-semibold tracking-wider text-outline uppercase group-focus-within:text-primary transition-colors z-10">
                Mobile Number
              </label>
              <CountryPhoneInput
                value={customerMobile}
                onChange={(phone) => setCustomerMobile(phone)}
              />
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative w-full">
            <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-secondary">
              search
            </span>
            <input
              className="w-full bg-[#1C1C1C] border border-[#4d4635]/35 rounded-xl pl-12 pr-24 py-3.5 focus:outline-none focus:border-primary placeholder:text-secondary font-body text-sm"
              placeholder="Search products by name or SKU..."
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="text-outline-variant hover:text-on-surface w-9 h-9 flex items-center justify-center"
                  aria-label="Clear search"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsScannerOpen(true)}
                className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/20 transition-colors"
                aria-label="Open barcode scanner"
              >
                <span className="material-symbols-outlined text-[20px]">barcode_scanner</span>
              </button>
            </div>

            {/* Floating Search Results Dropdown */}
            {searchQuery && (
              <div className="absolute left-0 right-0 top-[52px] bg-[#121212] border border-[#4d4635]/30 rounded-xl shadow-2xl z-50 max-h-60 overflow-y-auto divide-y divide-[#4d4635]/15">
                {(!searchResults || searchResults.length === 0) ? (
                  <div className="p-4 text-center text-sm text-secondary">No products found</div>
                ) : (
                  (searchResults || []).map((product) => (
                    <div
                      key={product._id}
                      onClick={() => addToCart(product)}
                      className="p-3 flex items-center justify-between hover:bg-[#1C1C1C] cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <ProductImage
                          src={product.imageUrl}
                          alt={product.name}
                          productName={product.name}
                          className="w-10 h-10 rounded-lg object-cover bg-surface-container"
                        />
                        <div>
                          <p className="text-sm font-semibold text-on-surface">{product.name}</p>
                          <p className="text-[10px] text-outline tracking-wider uppercase font-semibold">
                            SKU: {product.sku} • Stock: {product.stock}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-primary">{formatINR(product.price)}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* Cart Item list */}
        <div className="flex-1 overflow-y-auto mt-6 space-y-3 pr-1">
          {scanFeedback ? (
            <div className="rounded-xl border border-primary/20 bg-primary/10 px-4 py-3 text-sm text-primary mb-2">
              {scanFeedback}
            </div>
          ) : null}

          {(!pricedCartItems || pricedCartItems.length === 0) ? (
            <div className="flex flex-col items-center justify-center h-full text-secondary opacity-60 border border-dashed border-[#4d4635]/25 rounded-2xl p-8">
              <span className="material-symbols-outlined text-4xl mb-2">shopping_bag</span>
              <p className="text-sm font-medium">Your sales cart is empty</p>
              <p className="text-xs text-outline mt-1 text-center">
                Search for items or scan barcode to add them.
              </p>
            </div>
          ) : (
            (pricedCartItems || []).map((item) => {
              const itemKey = item.cartItemId || `${item._id}-${item.size || "Free Size"}`;
              const isOverridden =
                item.customPrice !== undefined &&
                item.customPrice !== item.originalPrice;
              const hasDiscount = item.unitDiscount > 0;

              return (
                <div
                  key={itemKey}
                  className="bg-[#121212] rounded-xl p-3.5 border border-[#4d4635]/15 hover:border-primary/20 transition-all duration-300 flex flex-col sm:flex-row gap-4 sm:items-center relative"
                >
                  {/* LEFT: Product image, name, SKU, size, price */}
                  <div className="flex flex-1 gap-3.5 min-w-0">
                    <div className="w-16 h-16 sm:w-14 sm:h-14 rounded-lg bg-surface-variant overflow-hidden shrink-0 border border-[#4d4635]/10">
                      <ProductImage src={item.imageUrl} alt={item.name} productName={item.name} className="w-full h-full object-cover" />
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-center">
                      <h3 className="text-xs sm:text-sm font-semibold text-on-background truncate leading-snug pr-12 sm:pr-0">
                        {item.name}
                      </h3>

                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span className="px-1.5 py-0.5 rounded text-[8px] uppercase font-bold bg-black border border-[#4d4635]/20 text-secondary">
                          {item.category || "UNSTITCHED"}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[9px] uppercase font-extrabold bg-[#f2ca50]/15 border border-[#f2ca50]/30 text-[#f2ca50]">
                          Size: {item.size || "Free Size"}
                        </span>
                        {item.sku && (
                          <span className="text-[9px] sm:text-[10px] font-medium tracking-wider text-outline uppercase">
                            SKU: {item.sku}
                          </span>
                        )}
                      </div>

                      {/* Price breakdown: MRP, discount, effective price */}
                      <div className="flex items-center gap-2 mt-1.5">
                        {hasDiscount ? (
                          <>
                            <span className="text-[10px] sm:text-[11px] text-outline line-through">
                              {formatINR(item.mrp)}
                            </span>
                            <span className="text-[9px] font-bold text-emerald-400 bg-emerald-500/10 px-1 py-0.5 rounded">
                              −{formatINR(item.unitDiscount)}
                            </span>
                            <span className="text-[11px] sm:text-xs font-bold text-primary">
                              {formatINR(item.effectivePrice)}
                            </span>
                          </>
                        ) : (
                          <span
                            className={`text-[11px] sm:text-xs font-bold ${
                              isOverridden ? "text-[#f2ca50]" : "text-secondary"
                            }`}
                          >
                            {formatINR(item.effectivePrice)}
                          </span>
                        )}
                        {isOverridden && (
                          <span className="text-[8px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-primary/15 text-primary border border-primary/20 font-bold">
                            Custom
                          </span>
                        )}
                      </div>

                      {/* Item Discount & Size Controls */}
                      <div className="flex flex-wrap items-center gap-1.5 mt-2 pt-1.5 border-t border-[#4d4635]/10 min-w-0">
                        <button
                          type="button"
                          onClick={() => openItemDiscount(item)}
                          className="px-2 py-0.5 rounded bg-surface border border-[#4d4635]/30 text-secondary hover:text-primary hover:border-primary/40 text-[10px] font-semibold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                        >
                          <span className="material-symbols-outlined text-xs">tune</span>
                          Size & Discount
                        </button>

                        <select
                          value={item.discountType || "NONE"}
                          onChange={(e) => {
                            const newType = e.target.value;
                            setCart(cart.map(c => (c.cartItemId || `${c._id}-${c.size || "Free Size"}`) === itemKey ? { ...c, discountType: newType, discountValue: "" } : c));
                          }}
                          className="bg-[#1c1c1c] text-on-surface border border-[#4d4635]/35 rounded px-1.5 py-0.5 text-[10px] focus:outline-none focus:border-primary font-semibold shrink-0"
                        >
                          <option value="NONE">No Disc</option>
                          <option value="FLAT">Flat ₹</option>
                          <option value="PERCENT">% Off</option>
                        </select>
                        {(item.discountType && item.discountType !== "NONE") && (
                          <input
                            type="number"
                            min="0"
                            placeholder="Value"
                            value={item.discountValue || ""}
                            onChange={(e) => {
                              const newVal = e.target.value;
                              setCart(cart.map(c => (c.cartItemId || `${c._id}-${c.size || "Free Size"}`) === itemKey ? { ...c, discountValue: newVal } : c));
                            }}
                            className="w-14 bg-[#1c1c1c] text-on-surface border border-[#4d4635]/35 rounded px-1 py-0.5 text-[10px] focus:outline-none focus:border-primary text-center font-semibold shrink-0"
                          />
                        )}
                        {hasDiscount && (
                          <span className="text-[10px] text-emerald-400 font-bold whitespace-nowrap">
                            (-{formatINR(item.lineDiscount)})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* RIGHT: Controls & Total */}
                  <div className="flex items-center justify-between sm:justify-end gap-3.5 shrink-0 self-stretch sm:self-auto border-t border-[#4d4635]/5 sm:border-t-0 pt-3 sm:pt-0 mt-1 sm:mt-0">
                    {/* Action buttons (Edit & Delete) */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openPriceOverride(item)}
                        className="w-9 h-9 rounded-full border border-[#4d4635]/30 text-secondary flex items-center justify-center hover:text-primary hover:border-primary/50 transition-colors cursor-pointer shrink-0 active:scale-95"
                        aria-label="Override price"
                        title="Override price for this bill"
                      >
                        <span className="material-symbols-outlined text-sm">edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => removeFromCart(itemKey)}
                        className="w-9 h-9 rounded-full border border-red-500/20 text-red-400 bg-red-500/5 flex items-center justify-center hover:bg-red-500/10 hover:text-red-300 hover:border-red-500/40 transition-colors cursor-pointer shrink-0 active:scale-95"
                        aria-label="Remove item"
                        title="Remove from cart"
                      >
                        <span className="material-symbols-outlined text-sm">delete</span>
                      </button>
                    </div>

                    {/* Quantity adjustments */}
                    <div className="flex items-center bg-black/40 rounded-full border border-[#4d4635]/25 p-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateQuantity(itemKey, -1)}
                        className="w-8 h-8 rounded-full text-secondary flex items-center justify-center hover:text-primary transition-colors cursor-pointer active:scale-90"
                      >
                        <span className="material-symbols-outlined text-xs">remove</span>
                      </button>
                      <span className="text-xs sm:text-sm font-semibold w-7 text-center select-none text-on-background">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(itemKey, 1)}
                        className="w-8 h-8 rounded-full text-secondary flex items-center justify-center hover:text-primary transition-colors cursor-pointer active:scale-90"
                      >
                        <span className="material-symbols-outlined text-xs">add</span>
                      </button>
                    </div>

                    {/* Total price for product */}
                    <div className="text-right w-20 shrink-0 hidden sm:block">
                      <p className="text-sm font-bold text-on-background">
                        {formatINR(item.lineTotal)}
                      </p>
                    </div>
                  </div>

                  {/* Mobile-only Top-Right Line Total Badge */}
                  <div className="absolute top-3.5 right-3.5 sm:hidden">
                    <p className="text-xs font-bold text-on-background bg-black/60 border border-[#4d4635]/15 rounded-md px-2 py-0.5">
                      {formatINR(item.lineTotal)}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      <BarcodeScanner
        open={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onDetected={handleBarcodeScan}
      />

      {/* Right Side: Order Summary Panel */}
      <section className="w-full lg:w-[380px] bg-[#121212] flex flex-col h-full shrink-0 shadow-[-8px_0_24px_rgba(0,0,0,0.5)] border-t lg:border-t-0 lg:border-l border-[#4d4635]/15 p-4 md:p-6 pb-24 lg:pb-6 overflow-y-auto">
        <div className="flex-1 flex flex-col justify-between">
          <div>
            <h2 className="font-headline text-2xl text-on-background mb-6">Summary</h2>
            <div className="space-y-4">
              <div className="flex justify-between items-center text-secondary text-sm">
                <span>Subtotal</span>
                <span className="text-on-background font-medium">{formatINR(grossSubtotal)}</span>
              </div>

              {totalItemDiscount > 0 && (
                <div className="flex justify-between items-center text-emerald-400 text-sm font-medium">
                  <span>Item Discounts</span>
                  <span>− {formatINR(totalItemDiscount)}</span>
                </div>
              )}

              {billDiscountAmount > 0 && (
                <div className="flex justify-between items-center text-primary text-sm font-medium">
                  <span>Bill Discount</span>
                  <span>− {formatINR(billDiscountAmount)}</span>
                </div>
              )}

              <div className="pt-4 border-t border-[#4d4635]/20">
                <label className="text-[10px] font-semibold tracking-wider text-outline uppercase mb-2 block">
                  Discount Type
                </label>
                <div className="flex gap-2 mb-3">
                  <button
                    type="button"
                    onClick={() => setDiscountMode("NONE")}
                    className={`flex-1 py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wider border transition-colors ${
                      discountMode === "NONE"
                        ? "bg-primary text-black border-primary"
                        : "border-[#4d4635]/35 text-secondary hover:border-primary/30"
                    }`}
                  >
                    None
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiscountMode("FLAT")}
                    className={`flex-1 py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wider border transition-colors ${
                      discountMode === "FLAT"
                        ? "bg-primary text-black border-primary"
                        : "border-[#4d4635]/35 text-secondary hover:border-primary/30"
                    }`}
                  >
                    Flat
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiscountMode("PERCENT")}
                    className={`flex-1 py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wider border transition-colors ${
                      discountMode === "PERCENT"
                        ? "bg-primary text-black border-primary"
                        : "border-[#4d4635]/35 text-secondary hover:border-primary/30"
                    }`}
                  >
                    %
                  </button>
                </div>

                {discountMode !== "NONE" && (
                  <input
                    className="w-full bg-background text-on-background border border-[#4d4635]/35 rounded-lg px-3 py-2.5 focus:border-primary placeholder:text-[#353535] text-sm focus:outline-none mb-3"
                    placeholder={
                      discountMode === "PERCENT"
                        ? "Enter discount percent"
                        : "Enter discount amount"
                    }
                    type="number"
                    min="0"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                  />
                )}

                <label className="text-[10px] font-semibold tracking-wider text-outline uppercase mb-2 block">
                  Promo Code
                </label>
                <div className="relative flex gap-2">
                  <input
                    className="flex-1 bg-background text-on-background border border-[#4d4635]/35 rounded-lg px-3 py-2.5 focus:border-primary placeholder:text-[#353535] text-sm focus:outline-none"
                    placeholder="Enter discount code..."
                    type="text"
                    value={discountCode}
                    onChange={(e) => setDiscountCode(e.target.value)}
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-[#4d4635]/20">
                <label className="text-[10px] font-semibold tracking-wider text-outline uppercase mb-2 block">
                  Payment Method
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {PAYMENT_METHODS.map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wider border transition-colors ${
                        paymentMethod === method
                          ? "bg-primary text-black border-primary"
                          : "border-[#4d4635]/35 text-secondary hover:border-primary/30"
                      }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>
                {paymentMethod === "UPI" ? (
                  <button
                    type="button"
                    onClick={() => setIsUpiModalOpen(true)}
                    className="mt-3 w-full min-h-[44px] rounded-xl border border-primary/25 bg-primary/10 text-primary text-xs font-semibold uppercase tracking-wider hover:bg-primary/15 transition-colors"
                  >
                    {upiPaid ? "✓ UPI Payment Completed" : "Open UPI QR Code"}
                  </button>
                ) : null}
                {paymentMethod === "CASH" && (
                  <div className="mt-3 rounded-xl bg-primary/10 border border-primary/20 p-3 flex items-center gap-2.5 text-primary text-xs font-semibold">
                    <span className="material-symbols-outlined text-base">payments</span>
                    <span>Direct Cash Payment Selected</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Grand Total + Checkout */}
          <div className="mt-6 pt-5 border-t border-primary/20">
            {/* Totals breakdown */}
            <div className="space-y-2 mb-4">
              <div className="flex justify-between items-center text-secondary text-xs">
                <span>MRP Total</span>
                <span>{formatINR(grossSubtotal)}</span>
              </div>
              {totalItemDiscount > 0 && (
                <div className="flex justify-between items-center text-emerald-400 text-xs font-semibold">
                  <span>Item Discount</span>
                  <span>− {formatINR(totalItemDiscount)}</span>
                </div>
              )}
              {discountAmount > 0 && (
                <div className="flex justify-between items-center text-primary text-xs font-semibold">
                  <span>Bill Discount</span>
                  <span>− {formatINR(discountAmount)}</span>
                </div>
              )}
            </div>

            {/* Grand Total highlight */}
            <div className="rounded-2xl bg-primary/8 border border-primary/20 px-4 py-3.5 flex justify-between items-center mb-4">
              <div>
                <p className="text-[9px] uppercase tracking-[0.25em] text-primary/70 font-semibold">
                  Grand Total
                </p>
                <p className="text-[10px] text-secondary mt-0.5">Payable Amount</p>
              </div>
              <span className="font-headline text-3xl text-primary tracking-tight">
                {formatINR(total)}
              </span>
            </div>

            {submitError ? (
              <p className="text-sm text-error mb-3">{submitError}</p>
            ) : null}
            <button
              id="generate-invoice-btn"
              onClick={handleCreateInvoice}
              disabled={isSubmitting || !isPaymentReady}
              className="w-full bg-primary text-black font-semibold text-xs uppercase tracking-wider py-4 rounded-xl flex items-center justify-center gap-2 hover:bg-[#ffe088] transition-all duration-200 active:scale-[0.98] shadow-[0_0_15px_rgba(212,175,55,0.2)] cursor-pointer disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-lg">point_of_sale</span>
              {isSubmitting
                ? "PROCESSING..."
                : paymentMethod === "UPI" && !upiPaid
                ? "COMPLETE UPI PAYMENT"
                : "GENERATE INVOICE"}
            </button>
          </div>
        </div>
      </section>

      <UpiPaymentModal
        open={isUpiModalOpen}
        amount={total}
        onClose={() => setIsUpiModalOpen(false)}
        onPaymentConfirmed={() => setUpiPaid(true)}
      />

      <InvoicePreviewModal
        open={isInvoicePreviewOpen}
        invoice={savedInvoice}
        onClose={() => setIsInvoicePreviewOpen(false)}
        onShareWhatsApp={shareInvoiceOnWhatsApp}
        onPrint={printInvoice}
      />

      {/* Price Override Modal */}
      <PriceOverrideModal
        open={isPriceOverrideOpen}
        item={priceOverrideItem}
        onSave={handlePriceOverrideSave}
        onClose={() => {
          setIsPriceOverrideOpen(false);
          setPriceOverrideItem(null);
        }}
      />

      {/* Manual Item Modal */}
      {isManualModalOpen && (
        <div className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 print:hidden animate-modal-pop">
          <div className="absolute inset-0" onClick={() => setIsManualModalOpen(false)} aria-hidden="true" />
          <div className="relative z-10 w-full max-w-md rounded-[28px] border border-[#4d4635]/25 bg-[radial-gradient(circle_at_top,_rgba(242,202,80,0.1),_transparent_45%),linear-gradient(180deg,#111111,#080808)] p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-6 border-b border-[#4d4635]/15 pb-4">
              <h3 className="text-xl font-headline text-primary tracking-wide">Manual Bill Item</h3>
              <button
                type="button"
                onClick={() => setIsManualModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-secondary hover:text-white transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-base">close</span>
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!manualName.trim()) {
                  alert("Product name is required!");
                  return;
                }
                const priceNum = Number(manualPrice) || 0;
                if (priceNum <= 0) {
                  alert("Price must be greater than 0!");
                  return;
                }

                // Add to cart
                const tempId = `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                setCart([
                  ...cart,
                  {
                    _id: tempId,
                    cartItemId: `${tempId}-${manualSize || "Free Size"}`,
                    name: manualName.trim(),
                    size: manualSize || "Free Size",
                    sku: `MS-MAN-${Date.now().toString(36).toUpperCase()}`,
                    mrp: priceNum,
                    cost: 0,
                    price: priceNum,
                    originalPrice: priceNum,
                    customPrice: priceNum,
                    quantity: Number(manualQty) || 1,
                    discountType: manualDiscountType,
                    discountValue: Number(manualDiscountValue) || 0,
                    isManual: true,
                    notes: manualNotes.trim(),
                    imageUrl: "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=400&q=80",
                  }
                ]);

                // Reset form & close
                setManualName("");
                setManualSize("Free Size");
                setManualPrice("");
                setManualQty("1");
                setManualDiscountType("NONE");
                setManualDiscountValue("");
                setManualNotes("");
                setIsManualModalOpen(false);
              }}
              className="space-y-4"
            >
              <div className="relative group">
                <label className="absolute -top-2 left-3 bg-[#101010] px-1 text-[9px] font-semibold tracking-wider text-outline uppercase group-focus-within:text-primary transition-colors z-10">
                  Product Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Pakistani Suit"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  className="w-full bg-[#1C1C1C] border border-[#4d4635]/35 rounded-lg px-4 py-2.5 text-on-surface focus:outline-none focus:border-primary text-sm h-11"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="relative group">
                  <label className="absolute -top-2 left-3 bg-[#101010] px-1 text-[9px] font-semibold tracking-wider text-outline uppercase group-focus-within:text-primary transition-colors z-10">
                    Dress Size
                  </label>
                  <select
                    value={manualSize}
                    onChange={(e) => setManualSize(e.target.value)}
                    className="w-full bg-[#1C1C1C] border border-[#4d4635]/35 rounded-lg px-3 py-2.5 text-on-surface focus:outline-none focus:border-primary text-sm h-11 font-semibold"
                  >
                    <option value="Free Size">Free Size</option>
                    <option value="XS">XS</option>
                    <option value="S">S</option>
                    <option value="M">M</option>
                    <option value="L">L</option>
                    <option value="XL">XL</option>
                    <option value="XXL">XXL</option>
                    <option value="3XL">3XL</option>
                    <option value="Custom">Custom</option>
                  </select>
                </div>
                <div className="relative group">
                  <label className="absolute -top-2 left-3 bg-[#101010] px-1 text-[9px] font-semibold tracking-wider text-outline uppercase group-focus-within:text-primary transition-colors z-10">
                    Quantity
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="1"
                    value={manualQty}
                    onChange={(e) => setManualQty(e.target.value)}
                    className="w-full bg-[#1C1C1C] border border-[#4d4635]/35 rounded-lg px-4 py-2.5 text-on-surface focus:outline-none focus:border-primary text-sm h-11"
                  />
                </div>
              </div>

              <div className="relative group">
                <label className="absolute -top-2 left-3 bg-[#101010] px-1 text-[9px] font-semibold tracking-wider text-primary uppercase group-focus-within:text-primary transition-colors z-10 font-bold">
                  Selling Price (₹)*
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  placeholder="2500"
                  value={manualPrice}
                  onChange={(e) => setManualPrice(e.target.value)}
                  className="w-full bg-[#1C1C1C] border border-primary/50 rounded-lg px-4 py-2.5 text-primary font-bold focus:outline-none focus:border-primary text-sm h-11"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="relative group">
                  <label className="absolute -top-2 left-3 bg-[#101010] px-1 text-[9px] font-semibold tracking-wider text-outline uppercase group-focus-within:text-primary transition-colors z-10">
                    Discount Type
                  </label>
                  <select
                    value={manualDiscountType}
                    onChange={(e) => setManualDiscountType(e.target.value)}
                    className="w-full bg-[#1C1C1C] border border-[#4d4635]/35 rounded-lg px-4 py-2.5 text-on-surface focus:outline-none focus:border-primary text-sm h-11 font-semibold"
                  >
                    <option value="NONE">None</option>
                    <option value="FLAT">Flat (₹)</option>
                    <option value="PERCENT">Percent (%)</option>
                  </select>
                </div>
                {manualDiscountType !== "NONE" && (
                  <div className="relative group">
                    <label className="absolute -top-2 left-3 bg-[#101010] px-1 text-[9px] font-semibold tracking-wider text-outline uppercase group-focus-within:text-primary transition-colors z-10">
                      Discount Value
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="e.g. 200"
                      value={manualDiscountValue}
                      onChange={(e) => setManualDiscountValue(e.target.value)}
                      className="w-full bg-[#1C1C1C] border border-[#4d4635]/35 rounded-lg px-4 py-2.5 text-on-surface focus:outline-none focus:border-primary text-sm h-11"
                    />
                  </div>
                )}
              </div>

              <div className="relative group">
                <label className="absolute -top-2 left-3 bg-[#101010] px-1 text-[9px] font-semibold tracking-wider text-outline uppercase group-focus-within:text-primary transition-colors z-10">
                  Notes
                </label>
                <input
                  type="text"
                  placeholder="e.g. Custom fitting remarks"
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  className="w-full bg-[#1C1C1C] border border-[#4d4635]/35 rounded-lg px-4 py-2.5 text-on-surface focus:outline-none focus:border-primary text-sm h-11"
                />
              </div>

              <div className="flex gap-3 pt-4 border-t border-[#4d4635]/15 mt-6">
                <button
                  type="button"
                  onClick={() => setIsManualModalOpen(false)}
                  className="flex-1 h-11 rounded-xl border border-white/10 text-white uppercase tracking-wider text-xs font-semibold hover:bg-white/5 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-grow h-11 rounded-xl bg-primary text-black font-semibold text-xs uppercase tracking-wider hover:bg-[#ffe088] transition-colors cursor-pointer"
                >
                  Add to Bill
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Scanned Product Full Details Modal */}
      <ScannedProductModal
        open={isScannedProductOpen}
        isOpen={isScannedProductOpen}
        notFound={!scannedProduct}
        errorMessage={!scannedProduct ? `No catalog product matched barcode: "${scannedBarcodeText}"` : ""}
        onClose={() => {
          setIsScannedProductOpen(false);
          setScannedProduct(null);
        }}
        product={scannedProduct}
        scannedCode={scannedBarcodeText}
        onAddToCart={(prod, qty, size) => {
          const chosenProduct = prod || scannedProduct;
          const chosenQty = typeof qty === "number" ? qty : (Number(prod?.quantity) || 1);
          const chosenSize = size || prod?.size || chosenProduct?.size || "Free Size";
          addToCart(chosenProduct, chosenQty, chosenSize);
          setScanFeedback(`Added ${chosenProduct.name} (${chosenSize}) × ${chosenQty} to cart`);
        }}
      />

      {/* Item-level Discount & Dress Size Modal */}
      <ItemDiscountModal
        open={isDiscountModalOpen}
        isOpen={isDiscountModalOpen}
        onClose={() => {
          setIsDiscountModalOpen(false);
          setDiscountModalItem(null);
        }}
        item={discountModalItem}
        onSave={({ discountType, discountValue, size, unitDiscount, totalDiscount, finalUnitPrice, lineTotal }) => {
          const targetKey = discountModalItem.cartItemId || `${discountModalItem._id}-${discountModalItem.size || "Free Size"}`;
          setCart(
            cart.map((c) =>
              (c.cartItemId || `${c._id}-${c.size || "Free Size"}`) === targetKey
                ? {
                    ...c,
                    size: size || c.size,
                    cartItemId: `${c._id}-${size || c.size || "Free Size"}`,
                    discountType,
                    discountValue,
                    discountAmount: unitDiscount !== undefined ? unitDiscount : (c.discountAmount || 0),
                    unitDiscount: unitDiscount !== undefined ? unitDiscount : (c.unitDiscount || 0),
                    price: finalUnitPrice !== undefined ? finalUnitPrice : c.price,
                    customPrice: finalUnitPrice !== undefined ? finalUnitPrice : c.customPrice,
                    effectivePrice: finalUnitPrice !== undefined ? finalUnitPrice : c.effectivePrice,
                    finalUnitPrice: finalUnitPrice !== undefined ? finalUnitPrice : c.finalUnitPrice,
                    lineTotal: lineTotal !== undefined ? lineTotal : c.lineTotal,
                  }
                : c
            )
          );
          setIsDiscountModalOpen(false);
          setDiscountModalItem(null);
        }}
      />
    </div>
  );
}
