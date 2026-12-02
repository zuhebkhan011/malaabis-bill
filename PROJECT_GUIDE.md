# Malaabis Studio — Complete Developer Guide

This document is the single source of truth for the Malaabis Studio project.
Every section is based on actual analysis of the codebase.

---

## QUICK START — Read These 12 Files First

| # | File | Why |
|---|------|-----|
| 1 | frontend/capacitor.config.json | App identity, bundle ID, platform settings |
| 2 | backend/src/server.js | All routes mounted, Socket.IO setup |
| 3 | backend/src/config/db.js | MongoDB connection, pool, pre-warming |
| 4 | frontend/src/services/apiConfig.js | How frontend resolves backend URL per platform |
| 5 | frontend/src/App.jsx | All application state, routing logic, real-time sync |
| 6 | frontend/src/components/layout/AppShell.jsx | Navigation shell, role-based access |
| 7 | frontend/src/pages/NewBill.jsx | Core POS billing screen (1232 lines) |
| 8 | backend/src/controllers/billController.js | Invoice creation, stock deduction, revisions |
| 9 | frontend/src/services/InvoicePDFService.jsx | PDF/print generation pipeline |
| 10 | backend/src/services/geminiService.js | Google Gemini AI OCR calls |
| 11 | .github/workflows/build-ios.yml | iOS IPA build pipeline |
| 12 | ios.md | Complete iOS sideloading guide |

---

## 1. PROJECT OVERVIEW

Malaabis Studio is a premium Point-of-Sale (POS) and inventory management application
built for a luxury designer clothing boutique. The name means "clothing" in Arabic/Urdu.

### What the Application Does

- Creates and manages sales invoices/bills for walk-in customers
- Manages a product catalog with SKU, barcode, category, stock, and pricing
- Scans barcodes using device camera to add products to bills instantly
- Generates professional A5 PDF invoices with a black/gold luxury theme
- Imports supplier invoices using AI (Google Gemini Vision)
- Manages suppliers and maintains full purchase history
- Provides sales reports and analytics dashboards
- Works offline via IndexedDB queue, syncs when connectivity resumes
- Syncs in real-time across multiple devices using Socket.IO WebSockets
- Runs as web app, Android APK, and iOS IPA from the same codebase using Capacitor

### Main Features

| Feature | Description |
|---------|-------------|
| POS Billing | Cart-based checkout with SKU/barcode scanning |
| Invoice PDF | A5-format pixel-perfect PDF with QR code + barcode |
| AI Import | Google Gemini OCR extracts products from supplier invoice photos |
| Inventory | Full product CRUD, category management, stock tracking |
| Offline Mode | IndexedDB queue + background sync |
| Real-time Sync | Socket.IO events push changes to all connected devices |
| AI Assistant | Natural language store queries answered by Gemini |
| AI OS | Store operating system: health dashboard, reorder alerts, backup |
| Reports | Sales dashboard with daily/monthly analytics |
| UPI Payments | QR code generator for UPI payment scanning |
| Suppliers | Supplier CRM with purchase history |

### Overall Architecture

```
CLIENT APPS (Web / Android APK / iOS IPA)
  React 19 SPA + Vite + Capacitor
        |
        | HTTP REST + WebSocket
        v
  BACKEND: Node.js Express 5 + Socket.IO 4
  Port 5000 (local) / https://malaabis-bill.onrender.com (prod)
        |
        | Mongoose ODM
        v
  MongoDB Atlas
  Collections: products, bills, suppliers,
               purchasehistories, settings, productmappinglearnings
        |
        | HTTPS API
        v
  Google Gemini AI API
  generativelanguage.googleapis.com
```

---

## 2. PROJECT STRUCTURE

```
malaabis-bill/
├── .github/workflows/build-ios.yml    <- GitHub Actions iOS IPA build
├── backend/
│   ├── .env                            <- Secrets (git-ignored)
│   ├── .env.example                    <- Env var template
│   ├── src/
│   │   ├── server.js                   <- ENTRY POINT
│   │   ├── config/db.js                <- MongoDB connection
│   │   ├── models/
│   │   │   ├── Bill.js
│   │   │   ├── Product.js
│   │   │   ├── Supplier.js
│   │   │   ├── PurchaseHistory.js
│   │   │   ├── Setting.js
│   │   │   └── ProductMappingLearning.js
│   │   ├── routes/
│   │   │   ├── billRoutes.js
│   │   │   ├── productRoutes.js
│   │   │   ├── reportRoutes.js
│   │   │   ├── settingRoutes.js
│   │   │   ├── aiImportRoutes.js
│   │   │   ├── aiAssistantRoutes.js
│   │   │   └── aiOSRoutes.js
│   │   ├── controllers/
│   │   │   ├── billController.js       <- CORE billing logic
│   │   │   ├── productController.js
│   │   │   ├── reportController.js
│   │   │   ├── settingController.js
│   │   │   ├── aiImportController.js
│   │   │   ├── aiAssistantController.js
│   │   │   └── aiOSController.js
│   │   ├── services/
│   │   │   ├── geminiService.js        <- Gemini API calls
│   │   │   ├── PurchaseImportService.js
│   │   │   ├── InventoryUpdateService.js
│   │   │   ├── TransactionManager.js
│   │   │   ├── DuplicateInvoiceChecker.js
│   │   │   ├── ImportReportService.js
│   │   │   ├── aiLearningService.js
│   │   │   ├── priceIntelligenceService.js
│   │   │   └── biAnalyticsService.js
│   │   └── utils/jsonValidator.js
│   └── uploads/                        <- Product image files
├── frontend/
│   ├── capacitor.config.json           <- Capacitor config
│   ├── vite.config.js
│   ├── index.html
│   ├── public/logo.png                 <- Store logo
│   ├── android/                        <- Capacitor Android project
│   ├── ios/App/App/Info.plist          <- iOS permissions
│   └── src/
│       ├── main.jsx                    <- React entry point
│       ├── App.jsx                     <- ROOT: all state + routing
│       ├── components/
│       │   ├── layout/AppShell.jsx     <- Navigation + role access
│       │   ├── invoice/
│       │   │   ├── InvoiceTemplate.jsx
│       │   │   └── InvoicePreviewModal.jsx
│       │   ├── barcode/BarcodeScanner.jsx
│       │   ├── billing/
│       │   │   ├── CountryPhoneInput.jsx
│       │   │   └── PriceOverrideModal.jsx
│       │   ├── payments/UpiPaymentModal.jsx
│       │   ├── AIPurchaseImport/       <- 10 AI import UI components
│       │   ├── ProductImage.jsx
│       │   └── SyncIndicator.jsx
│       ├── pages/
│       │   ├── Login.jsx               <- Client-side only
│       │   ├── Dashboard.jsx
│       │   ├── NewBill.jsx             <- CORE POS (1232 lines)
│       │   ├── Inventory.jsx
│       │   ├── Reports.jsx
│       │   ├── SavedInvoices.jsx
│       │   ├── Settings.jsx
│       │   └── AIPurchaseImport/
│       │       ├── AIPurchaseImportPage.jsx
│       │       ├── SuppliersPage.jsx
│       │       ├── PurchaseAnalyticsPage.jsx
│       │       ├── AIAssistantPage.jsx
│       │       └── AIOperatingSystemPage.jsx
│       ├── services/
│       │   ├── apiConfig.js            <- Platform-aware URL resolver
│       │   ├── productApi.js
│       │   ├── billingApi.js
│       │   ├── offlineService.js
│       │   ├── InvoicePDFService.jsx
│       │   ├── purchaseImportService.js
│       │   ├── aiAssistantService.js
│       │   └── aiOSService.js
│       └── utils/
│           ├── currency.js             <- formatINR()
│           ├── imageUrl.jsx
│           └── offlineSync.js          <- IndexedDB v3 schema
├── build-apk.ps1                       <- Android build script
├── run-windows.bat                     <- One-click dev launcher
├── open-port-5000.bat                  <- Firewall helper
├── ios.md                              <- iOS sideloading guide
└── Malaabis-Studio.apk                 <- Pre-built debug APK
```

---

## 3. FRONTEND

### Framework and Libraries

| Library | Version | Purpose |
|---------|---------|---------|
| React | 19.2.6 | UI framework |
| Vite | 8.x | Build tool + dev server |
| TailwindCSS | 4.3 (via @tailwindcss/vite) | Utility-first CSS |
| @capacitor/core | 8.3.4 | Native app bridge |
| @capacitor/filesystem | 8.1.2 | Write PDF to device cache |
| @capacitor/share | 8.0.1 | Native share sheet |
| socket.io-client | 4.8.3 | WebSocket real-time sync |
| jspdf | 4.2.1 | PDF document generation |
| html2canvas | 1.4.1 | React component to canvas to PDF |
| @ericblade/quagga2 | 1.12.1 | Camera-based barcode scanning |
| react-barcode | 1.6.1 | Barcode image renderer (invoice) |
| react-qr-code | 2.0.21 | QR code renderer (invoice) |
| qrcode | 1.5.4 | QR code generator (UPI payment) |
| react-phone-input-2 | 2.15.1 | Country-code phone number input |

### Routing

Malaabis does NOT use React Router. Navigation is managed via a `currentView`
string state in `App.jsx`. AppShell calls `setCurrentView()`, and App.jsx
conditionally renders the correct page component.

| currentView | Component | Description |
|-------------|-----------|-------------|
| "dashboard" | Dashboard | Home stats |
| "billing" | NewBill | POS checkout |
| "inventory" | Inventory | Product catalog |
| "reports" | Reports | Sales analytics |
| "saved_invoices" | SavedInvoices | Invoice history |
| "purchase_import" | AIPurchaseImportPage | AI import flow |
| "suppliers" | SuppliersPage | Supplier CRM |
| "purchase_analytics" | PurchaseAnalyticsPage | BI analytics |
| "ai_assistant" | AIAssistantPage | Natural language Q&A |
| "operating_system" | AIOperatingSystemPage | Store OS dashboard |
| "settings" | Settings | Configuration |

Heavy pages (AI pages, Settings) are lazy-loaded with React.lazy() + Suspense.

### State Management

No Redux, Zustand, or Context API. All state lives in `App.jsx` via useState.

| State | Type | Description |
|-------|------|-------------|
| user | Object/null | { username, role } |
| currentView | String | Active page |
| products | Array | All catalog products |
| recentBills | Array | Recent invoices |
| savedInvoices | Array | All invoices (server + offline) |
| isOffline | Boolean | Network connectivity |
| syncStatus | String | idle/syncing/ok/failed |
| socketStatus | String | disconnected/connecting/connected |
| activeEditBill | Object/null | Invoice being edited |

### API Communication (apiConfig.js)

- Android/iOS native -> https://malaabis-bill.onrender.com
- localhost -> http://localhost:5000
- LAN IP (192.168.x.x) -> http://<same-ip>:5000
- Elsewhere -> VITE_API_URL env var or Render URL

### Authentication

Login is entirely client-side. Login.jsx accepts username + role (admin/manager/staff).
No backend call is made. Role-based access is enforced only in AppShell.jsx hasAccess().

### Responsive UI

- Desktop (md+ breakpoint): Fixed left sidebar
- Mobile: Collapsible drawer + bottom nav (5 tabs)
- Native: env(safe-area-inset-*) CSS variables for notch/Dynamic Island

---

## 4. BILLING / POS SYSTEM

### Complete Bill Creation Flow

```
1. User opens "New Bill" (currentView = "billing")
2. NewBill.jsx renders product grid, cart, customer form, payment selector
3. User adds products by tapping OR scanning barcode
4. Cart updates with quantity, price, discount per item
5. User fills customer name + phone
6. User selects payment: CASH / UPI / CARD
   -> If UPI: UpiPaymentModal generates QR code from VITE_UPI_ID
7. User clicks "Checkout"
8. If OFFLINE: offlineService.queueBill(payload) -> IndexedDB syncQueue
   If ONLINE:  billingApi.createBill(payload) -> POST /bills/checkout
               -> billController.createBill():
                  a. Idempotency check by clientId
                  b. Validate items, customer, payment
                  c. Load manualItemMode setting from DB
                  d. Bulk-fetch catalog products (1 query)
                  e. Validate stock for catalog items
                  f. Product.bulkWrite() deducts stock atomically
                  g. Bill.create() saves invoice to MongoDB
                  h. req.io.emit("invoice-created", "stock-updated", "reports-updated")
                  i. Returns saved bill with invoiceNumber
9. App.jsx handleBillSaved() updates local state instantly
10. InvoicePreviewModal opens
11. User downloads PDF / prints / shares via WhatsApp
```

### Invoice Numbering (billController.js buildInvoiceNumber())

Format: MS-<base36-timestamp>-<4-char-random>
Example: MS-LZQR4T3A-K9P2

### Cart Item Fields

_id, name, price, quantity, isManual, discountType, discountValue,
discountAmount, customPrice, sku, notes

### Barcode Scanning (BarcodeScanner.jsx + Quagga2)

- Detects EAN-13, EAN-8, Code128, Code39 from live camera
- 1400ms deduplication window
- Match in products -> addToCart; No match -> lookup bill by code
- Haptic feedback: navigator.vibrate(40) on mobile

### PDF Generation Pipeline (InvoicePDFService.jsx)

1. Create hidden off-screen div
2. Mount <InvoiceTemplate invoice={invoice}/> via React createRoot
3. Wait for all <img> elements to load (up to 1s each)
4. Wait 150ms for font + barcode canvas render
5. html2canvas(el, { scale: 2, width: 794 }) -> canvas image
6. Slice canvas into A5 pages (148x210mm)
7. Add each slice as JPEG to jsPDF document
8. Clean up DOM, return pdf object

Saving:
- Native (Android/iOS): Filesystem.writeFile() -> Share.share()
- Web desktop: blob URL -> <a download> click
- Web mobile: blob URL -> new tab

---

## 5. PRODUCT / CATALOG SYSTEM

### Product Schema (backend/src/models/Product.js)

| Field | Type | Notes |
|-------|------|-------|
| name | String | Required |
| price | Number | Selling price (INR), required |
| stock | Number | Required |
| category | String | Default "UNSTITCHED" |
| sku | String | Optional, auto-generated on AI import |
| barcode | String | Optional |
| brand | String | Optional |
| supplier | String | Text name (denormalized, NOT a ref) |
| purchasePrice | Number | Cost price |
| imageUrl | String | Primary image path |
| images | [String] | All image paths |
| status | String | "active" or "draft" |

### Product Images

Stored in backend/uploads/. productController.js saveBase64Image() converts
base64 -> file. Old images deleted via deleteLocalImage() on update/delete.
Served at /uploads/* as static files.

### Auto-Generated SKU (AI Import)

ML-<base36-timestamp>-<4-char-random> (e.g., ML-LZQR4T-K9P2)

### Stock Tracking

- Decremented: billController.createBill() via Product.bulkWrite()
- Incremented: InventoryUpdateService.processImportItems() on supplier import
- Real-time broadcast: req.io.emit("stock-updated") to all clients

### Manual Billing Items (isManual: true)

- Mode A (default): exists only in the bill, no catalog effect
- Mode B: auto-creates a "draft" product in catalog for future reuse

---

## 6. AI FEATURES

### All AI Features

| Feature | Technology |
|---------|-----------|
| AI Import: OCR supplier invoices | Google Gemini API (vision) |
| AI Assistant: natural language Q&A | Google Gemini API (text) |
| AI OS: store dashboard | MongoDB aggregation |
| AI Learning: name -> product mapping | ProductMappingLearning collection |
| Price Intelligence: price drop detection | priceIntelligenceService.js |

### Gemini API (backend/src/services/geminiService.js)

Endpoint: https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={GEMINI_API_KEY}

Models tried in order:
1. gemini-3.6-flash
2. gemini-3.5-flash (fallback)

- 90-second timeout via AbortController
- File converted to base64 from buffer before sending
- GEMINI_API_KEY stored only in backend/.env — never in frontend

### AI Import Full Flow

```
User uploads invoice image/PDF
    -> Client: compress if > 1.5MB, XHR POST /ai-import/analyze with progress %

POST /ai-import/analyze -> aiImportController.analyzeInvoice()
    -> geminiService.extractInvoiceData(buffer, mimeType)
    -> jsonValidator.validateAndSanitizeInvoice(rawJson)
    -> Load catalog + ProductMappingLearning from MongoDB
    -> Fuzzy match each extracted product:
        "exact"   -> same barcode/SKU in catalog
        "similar" -> Sorensen-Dice similarity >= 0.6
        "new"     -> no match found
    -> priceIntelligenceService: compare vs last purchase price
    -> Return structured match result

User reviews in MatchReviewTable.jsx, clicks "Confirm Import"

POST /ai-import/commit -> PurchaseImportService.importInvoice()
    -> DuplicateInvoiceChecker.checkDuplicate()
    -> TransactionManager.runInTransaction(session):
       -> InventoryUpdateService.processImportItems()
          "exact" -> stock += qty, update prices
          "new"   -> Product.create() with auto SKU
       -> Supplier.findOneAndUpdate() (upsert)
       -> PurchaseHistory.create()
    -> aiLearningService.recordMappings()
    -> req.io.emit("product-updated"/"product-created")
    -> Return import summary

POST /ai-import/undo
    -> InventoryUpdateService.rollbackImportItems()
       -> Restore stock snapshots, delete new products
    -> PurchaseHistory.status = "undone"
```

### AI OS Dashboard Endpoints

| Endpoint | Description |
|---------|-------------|
| GET /ai-assistant/os/summary | Store overview: sales, inventory stats |
| GET /ai-assistant/os/customers | Customer analysis from bills |
| GET /ai-assistant/os/reorders | Low-stock reorder suggestions |
| GET /ai-assistant/os/health | System diagnostics |
| GET /ai-assistant/os/backup | JSON export of entire database |
| POST /ai-assistant/os/restore | Restore from backup JSON |

---

## 7. BACKEND

### Server Entry Point (backend/src/server.js)

1. dotenv.config() loads .env
2. Creates Express app + HTTP server + socket.io Server
3. connectDB() connects to MongoDB Atlas
4. Registers middleware: CORS, JSON 50MB, URL-encoded 50MB
5. Serves backend/uploads/ at /uploads (static)
6. Injects req.io = io on every request
7. Mounts all routers
8. Starts on 0.0.0.0:5000

### Route Map

| Mount Path | Description |
|-----------|-------------|
| GET / | Health check: "Malaabis API OK" |
| GET /users | Hardcoded user list |
| /products | Product CRUD + system reset |
| /bills | Invoice CRUD + PDF upload |
| /reports | Sales analytics |
| /settings | App key-value settings |
| /ai-import | AI invoice analysis + commit + undo |
| /ai-assistant | AI chat |
| /ai-assistant/os | Store OS endpoints |

### All API Endpoints

Products:
  GET    /products                           -> getProducts
  POST   /products                           -> createProduct
  PUT    /products/:id                       -> updateProduct
  DELETE /products/:id                       -> deleteProduct
  POST   /products/system-reset-database     -> systemResetDatabase

Bills:
  GET    /bills                              -> getBills (pdfData excluded)
  GET    /bills/:id                          -> getBillById (multi-field lookup)
  POST   /bills/checkout                     -> createBill
  PUT    /bills/:id                          -> updateBill + stock reconcile
  PUT    /bills/:id/pdf                      -> updateBillPDF
  DELETE /bills/:id                          -> deleteBill

Other:
  GET    /reports/dashboard                  -> Sales analytics aggregate
  GET    /settings                           -> All settings
  POST   /settings                           -> Upsert settings
  POST   /ai-import/analyze                  -> OCR + fuzzy match
  POST   /ai-import/commit                   -> Transactional import
  POST   /ai-import/undo                     -> Rollback import
  POST   /ai-assistant/chat                  -> AI Q&A

### Error Handling

- try/catch in each controller -> res.status(500).json({ message })
- Validation failures -> res.status(400).json({ message })
- Bill checkout: if stock deduct fails, loop stockChanges to restore
- AI import: InventoryUpdateService.rollbackImportItems() on failure
- Gemini: try model 1, fallback to model 2, then throw

---

## 8. DATABASE

### Technology

MongoDB Atlas (cloud). Mongoose ODM for schemas and queries.

### Connection (backend/src/config/db.js)

- DNS override to 8.8.8.8/1.1.1.1 (bypasses ISP DNS issues)
- Pool: min 5, max 25 connections
- Timeouts: serverSelection 5s, socket 45s, connect 10s
- Pre-warms Product, Bill, Setting 100ms after connect

### Collections

#### products
name(req), price(req), stock(req), category("UNSTITCHED"), sku,
barcode, brand, supplier(text), purchasePrice, imageUrl, images[], status

#### bills
invoiceNumber(req,unique), clientId, customerName(req), customerMobile,
items[](min 1), subtotal, gstRate(0.17), gstAmount, discountType,
discountValue, discountAmount, total(req), paymentMethod, cashReceived,
cashChange, pdfData(base64), revisions[], timestamps

billItemSchema: product(ObjectId ref), name, sku, quantity, price,
discountType, discountValue, discountAmount, isManual, notes, lineTotal

#### suppliers
name(unique), phone, email, address, gstNumber, brand,
categoriesSupplied, totalPurchaseValue, totalInvoices, outstandingBalance, notes

#### purchasehistories
supplierName, invoiceNumber, invoiceDate, products[], totalItems,
totalAmount, originalInvoiceImage, aiExtractedJson, stockSnapshots[],
createdProductIds[], status("completed"/"undone")

#### settings
{ key: String(unique), value: Mixed }
Currently: manualItemMode -> "A" or "B"

#### productmappinglearnings
{ rawName: String(lowercase unique), productId: ObjectId, matchedName: String }

### Entity Relationships

- bills.items[].product -> products._id (optional; null for manual items)
- purchasehistories.stockSnapshots[].productId -> products._id
- purchasehistories.createdProductIds[] -> products._id
- productmappinglearnings.productId -> products._id
- products.supplier -> supplier name STRING (denormalized, not a ref)

---

## 9. ENVIRONMENT VARIABLES

Never commit actual values. Only names are documented here.

### Backend (backend/.env)

  PORT         - Server port (default: 5000)
  MONGO_URL    - Full MongoDB Atlas connection string [REQUIRED]
  GEMINI_API_KEY - Google AI Studio API key [REQUIRED]

### Frontend (frontend/.env)

Bundled into client JS by Vite. Never put secrets here.
  VITE_API_URL  - Override backend URL (optional)
  VITE_UPI_ID   - UPI ID for QR payment (optional)

---

## 10. ANDROID APP

### Architecture

Capacitor embeds the built React SPA into an Android WebView (CapacitorWebView).
The native shell handles WebView lifecycle, plugin bridges, and app icon/splash.

### Capacitor Config (capacitor.config.json)

  appId: "com.malaabis.pos"   (Android package name)
  appName: "Malaabis"
  webDir: "dist"              (Vite output folder)
  androidScheme: "https"      (required for modern browser APIs)

### Native Plugins

  @capacitor/filesystem  -> Write PDF to Directory.Cache
  @capacitor/share       -> Android native share sheet

Camera uses navigator.mediaDevices.getUserMedia() directly.

### Build Process (build-apk.ps1)

1. npm run build -> dist/
2. Stop all Gradle daemons + Java processes (prevents file locks)
3. Manually copy dist/ to android/app/src/main/assets/public/
   (bypasses OneDrive reparse-point placeholders on Windows)
4. Clean stale Gradle caches
5. ./gradlew assembleDebug --no-daemon
Output: android/app/build/outputs/apk/debug/app-debug.apk

A pre-built debug APK (Malaabis-Studio.apk) is committed to the repo root.

### Backend Connectivity

apiConfig.js detects Capacitor.isNativePlatform() === true on Android
-> routes all API/Socket.IO calls to the Render production backend.
Android does not talk to localhost.

---

## 11. iOS APP

### Bundle ID

com.malaabis.pos (set in capacitor.config.json, enforced in Xcode)

### iOS Permissions (frontend/ios/App/App/Info.plist)

  NSCameraUsageDescription          -> Barcode scanning in billing
  NSPhotoLibraryUsageDescription    -> Import supplier invoice images
  NSPhotoLibraryAddUsageDescription -> Save PDFs to photo library
  NSAppTransportSecurity.NSAllowsArbitraryLoads: true

### PDF/Share on iOS

1. InvoicePDFService detects Capacitor.isNativePlatform() === true
2. html2canvas + jsPDF renders PDF in WKWebView
3. Filesystem.writeFile() stores to Directory.Cache
4. Share.share({ url }) -> iOS UIActivityViewController

### GitHub Actions iOS Build (.github/workflows/ios-build.yml)

Triggered: manual dispatch OR push to main

Steps:
1. Checkout + Node.js 22
2. npm ci in frontend/
3. npm run build
4. npx cap sync ios
5. xcodebuild -resolvePackageDependencies
6. xcodebuild archive (CODE_SIGNING_ALLOWED=NO)
7. Package IPA: mkdir Payload && cp App.app Payload/ && zip -r -y Malaabis-Studio-unsigned.ipa Payload
8. Upload Malaabis-Studio-iOS-Unsigned-IPA artifact (14-day retention)

### IPA Installation (Sideloadly — Free)

1. Download Malaabis.ipa from GitHub Actions Artifacts
2. Install iTunes (from apple.com) + iCloud for Windows
3. Install Sideloadly (sideloadly.io)
4. Connect iPhone via USB, Trust the computer
5. Drag .ipa into Sideloadly, enter Apple ID
6. After install: Settings -> General -> VPN & Device Management -> Trust
7. iOS 16+: Settings -> Privacy & Security -> Developer Mode -> ON

See ios.md for the complete illustrated step-by-step guide.

---

## 12. API FLOW DIAGRAMS

### Login Flow

```
Login.jsx handleSubmit()
    -> onLogin({ username, role })   [NO backend call]
    -> App.jsx setUser({ username, role })
    -> AppShell + Dashboard visible
```

### Creating a Bill

```
NewBill.jsx handleCheckout()
    -> OFFLINE: offlineService.queueBill(payload) -> IndexedDB
    -> ONLINE:  POST /bills/checkout
                -> billController.createBill()
                   1. Bill.findOne({ clientId }) - idempotency
                   2. Validate items, customerName, paymentMethod
                   3. Setting.findOne({ key: "manualItemMode" })
                   4. Product.find({ _id: { $in: catalogIds } })
                   5. Validate stock
                   6. Product.bulkWrite([...decrements])
                   7. req.io.emit("stock-updated")
                   8. Bill.create(billDoc)
                   9. req.io.emit("invoice-created", "reports-updated")
                   10. res.status(201).json(savedBill)
                -> App.jsx handleBillSaved(bill)
                -> InvoicePreviewModal opens
```

### Barcode Scan

```
Camera frame -> Quagga2 -> normalizeBarcode(code) -> 1400ms dedup
    -> navigator.vibrate(40)
    -> onDetected(code) in NewBill:
         1. Search products[] for sku/barcode
         2. Found -> addToCart
         3. Not found -> GET /bills/:code -> open InvoicePreviewModal
```

### AI Import

```
File selected -> compress if >1.5MB -> XHR POST /ai-import/analyze
    -> Gemini OCR -> fuzzy match -> price check -> return matches
User reviews -> POST /ai-import/commit
    -> Dup check -> Transaction -> stock update -> history record
    -> req.io.emit("product-updated/created")
    -> Undo button available -> POST /ai-import/undo -> rollback
```

### PDF Generation

```
"Download PDF" clicked
    -> _createPDFDocument():
       1. Hidden div + React createRoot + InvoiceTemplate
       2. Wait imgs + 150ms font
       3. html2canvas(el, { scale: 2, width: 794 })
       4. jsPDF slices -> JPEG pages
    -> Native: Filesystem.writeFile() -> Share.share()
    -> Web: blob URL -> <a>.click()
```

### Offline Sync

```
"offline" event -> setIsOffline(true)
Bill checkout -> offlineService.queueBill() -> IndexedDB syncQueue
"online" event -> offlineService.syncOnce():
    -> For each queued item: POST /bills/checkout with clientId
    -> On success: delete queue item
setInterval(syncOnce, 15000)   <- background heartbeat
```

---

## 13. IMPORTANT FUNCTIONS

### Frontend

| File | Function | Effect |
|------|----------|--------|
| App.jsx | fetchProducts() | GET /products -> update products state |
| App.jsx | fetchBills() | GET /bills + merge IndexedDB -> savedInvoices |
| App.jsx | handleBillSaved(bill) | Update state, save offline, fetch products |
| apiConfig.js | getApiBaseUrl() | Returns platform-correct backend URL |
| NewBill.jsx | handleCheckout() | Submit bill online or queue offline |
| NewBill.jsx | handleScanDetected(code) | Barcode -> add to cart or lookup invoice |
| InvoicePDFService | _createPDFDocument(invoice, size) | React render -> canvas -> jsPDF |
| InvoicePDFService | generateAndSave(invoice, size) | Download or share PDF |
| offlineService.js | syncOnce() | Flush IndexedDB queue to server |
| purchaseImportService | processInvoiceFile(file, onProgress) | XHR upload with % progress |
| BarcodeScanner.jsx | handleDetected(result) | Normalize -> dedup -> call onDetected |
| offlineSync.js | openDB() | Open malaabis_offline_v1 v3 with 4 stores |

### Backend

| File | Function | Effect |
|------|----------|--------|
| billController.js | createBill(req, res) | Validate -> stock bulkWrite -> Bill.create -> emit |
| billController.js | updateBill(req, res) | Diff items -> stock reconcile -> revision log |
| billController.js | buildInvoiceNumber() | Returns MS-<base36>-<random> |
| billController.js | getBillById(req, res) | Lookup by ID, invoiceNum, barcode, or clientId |
| productController.js | systemResetDatabase(req, res) | Delete all products + bills, emit database-reset |
| productController.js | saveBase64Image(base64) | base64 -> file -> return /uploads/ path |
| geminiService.js | extractInvoiceData(buffer, mimeType) | Call Gemini API -> raw JSON text |
| aiImportController.js | analyzeInvoice(req, res) | OCR -> match -> price check -> return matches |
| aiImportController.js | getDiceSimilarity(a, b) | Sorensen-Dice string similarity |
| aiImportController.js | commitImport(req, res) | Call PurchaseImportService -> emit events |
| PurchaseImportService | importInvoice(payload, override) | Dup check -> TX -> stock -> history |
| InventoryUpdateService | processImportItems(products, supplier, session) | Update/create products with snapshots |
| InventoryUpdateService | rollbackImportItems(ids, snaps, session) | Restore stock + delete new products |
| aiAssistantController.js | handleChat(req, res) | Store data -> Gemini context -> return text |

---

## 14. CONFIGURATION

### frontend/vite.config.js

```js
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
});
```

TailwindCSS v4 is a Vite plugin (not PostCSS). No custom port or proxy.

### Scripts

frontend/package.json:
  dev     -> vite (port 5173)
  build   -> vite build -> dist/
  preview -> vite preview

backend/package.json:
  start -> node src/server.js
  dev   -> nodemon src/server.js

### IndexedDB Schema (offlineSync.js)

Database: malaabis_offline_v1, version 3

| Store | Key | Purpose |
|-------|-----|---------|
| products | _id | Cached product catalog |
| syncQueue | id | Pending operations |
| invoices | _id | Locally saved invoices |
| productImages | id | Cached image data URLs |

Version 3 added productImages. Bumping DB_VERSION triggers onupgradeneeded migration.

---

## 15. DEPLOYMENT

### Local Development

```bat
run-windows.bat

# OR manually:
cd backend && npm install && npm run dev
cd frontend && npm install && npm run dev
# Open: http://localhost:5173
```

### LAN Access (Testing on Phone)

1. Run open-port-5000.bat (opens Windows Firewall port 5000)
2. Find PC IP: ipconfig -> IPv4 (e.g. 192.168.1.10)
3. Phone browser: http://192.168.1.10:5173
4. App auto-routes API calls to http://192.168.1.10:5000

### Production Backend (Render)

1. Push backend/ changes to GitHub
2. Render auto-deploys
3. Set env vars in Render dashboard: MONGO_URL, GEMINI_API_KEY
4. URL: https://malaabis-bill.onrender.com
NOTE: Render free tier spins down after inactivity (30-50s cold start).

### Android Build

```powershell
.\build-apk.ps1

# Manual:
cd frontend && npm run build
npx cap sync android
cd android && .\gradlew assembleDebug
# Output: android/app/build/outputs/apk/debug/app-debug.apk
```

Requirements: Android Studio, Java 17+, ANDROID_HOME env var.

### iOS Build

1. Push to main -> GitHub Actions auto-builds
2. Download Malaabis-iOS-IPA.zip from Artifacts
3. Install via Sideloadly (see Section 11)

---

## 16. TROUBLESHOOTING

### Backend fails to start
- Check backend/.env has MONGO_URL and GEMINI_API_KEY
- npm install if node_modules missing
- Port conflict: netstat -ano | findstr :5000 -> kill process
- Mongoose failure causes process.exit(1) — check terminal

### MongoDB won't connect
- Verify Atlas connection string in MONGO_URL
- Atlas -> Network Access -> Add IP 0.0.0.0/0 (dev)
- Check cluster is not paused (free tier pauses after 60 days)

### AI Import fails
- Check GEMINI_API_KEY is valid (aistudio.google.com)
- 90s timeout: try smaller image
- Check /ai-import/analyze response body for raw error
- Check Render logs for upstream connection failures

### PDF is blank
- InvoiceTemplate received null invoice prop
- html2canvas CORS: external image URLs may block canvas
- Logo missing: frontend/public/logo.png
- Check browser console for React errors before canvas capture

### Barcode scanner doesn't work
- Camera permission not granted
- getUserMedia requires localhost or HTTPS
- Check browser console for Quagga2 init errors
- Manual fallback: text input field in BarcodeScanner.jsx

### Android build fails
- OneDrive interference: use build-apk.ps1
- Gradle daemon lock: script kills Java processes first
- local.properties must have valid sdk.dir
- Run .\gradlew assembleDebug --stacktrace for detail

### iOS build fails (GitHub Actions)
- Download xcode-build-log artifact -> search for "error:"
- CODE_SIGNING_ALLOWED=NO is intentional, do not remove

### Products/bills not syncing
- Check SyncIndicator for socketStatus
- Render backend cold start: wait 30-50s
- Check req.io injection in server.js

### Offline sync not working
- Check browser console for IndexedDB errors
- clientId idempotency prevents duplicate bills on retry
- Check offlineService.syncOnce() output when back online

---

## 17. DATA FLOW MAP

```
USER ACTION
    -> React Component
    -> App.jsx state
    -> Service file (productApi, billingApi, etc.)
    -> apiConfig.js resolves URL
    -> Express backend
    -> Controller
    -> Mongoose -> MongoDB Atlas
    -> Optional: Gemini AI API
    -> res.json() -> frontend state update -> React re-render

SOCKET.IO EVENTS (broadcast to ALL clients):
  "product-created"  -> fetchProducts()
  "product-updated"  -> update product in state
  "product-deleted"  -> remove from state
  "stock-updated"    -> update product.stock
  "invoice-created"  -> add to savedInvoices
  "reports-updated"  -> signal Reports refresh
  "database-reset"   -> clear all state, reload

OFFLINE PATH:
  queueBill() -> IndexedDB syncQueue
  setInterval(15s) + "online" event -> syncOnce()
  -> POST /bills/checkout with clientId (idempotency)
  -> delete queue item on success
```

---

## 18. SAFE DEVELOPMENT RULES

### Critical Files (extreme care)

| File | Why |
|------|-----|
| backend/src/controllers/billController.js | Billing, stock, rollback, audit |
| backend/src/services/geminiService.js | Model names/prompt changes break AI import |
| backend/src/services/PurchaseImportService.js | Transaction logic |
| backend/src/services/InventoryUpdateService.js | Stock math |
| backend/src/services/TransactionManager.js | MongoDB session atomicity |
| backend/src/models/Bill.js | Schema changes break stored invoices |
| frontend/src/services/InvoicePDFService.jsx | Any change may produce blank PDFs |
| frontend/src/components/invoice/InvoiceTemplate.jsx | Affects all PDFs |
| frontend/src/services/apiConfig.js | Wrong URL breaks Android/iOS |
| frontend/src/utils/offlineSync.js | DB_VERSION bump needs migration |
| frontend/capacitor.config.json | Changing appId breaks existing installs |
| frontend/ios/App/App/Info.plist | Removing camera permission crashes iOS app |

### Safe to Modify Freely

- All page components (Dashboard, Reports, SavedInvoices) — read-only display
- All styling files (index.css, App.css)
- AppShell.jsx — navigation UI
- backend/src/controllers/reportController.js — read-only aggregations

---

## 19. APPENDIX — Backend Services

| Service | File | Responsibility |
|---------|------|---------------|
| Gemini OCR | geminiService.js | Gemini REST calls, model fallback, timeout |
| Import Orchestrator | PurchaseImportService.js | Dup check + transaction + history |
| Inventory | InventoryUpdateService.js | Stock update/create + undo rollback |
| Transaction | TransactionManager.js | session.withTransaction() wrapper |
| Dup Check | DuplicateInvoiceChecker.js | Same supplier+invoiceNum check |
| Import Report | ImportReportService.js | Human-readable import summary |
| AI Learning | aiLearningService.js | Read/write ProductMappingLearning |
| Price Intel | priceIntelligenceService.js | Compare vs historical purchase price |
| BI Analytics | biAnalyticsService.js | Aggregate PurchaseHistory for analytics |
| JSON Validator | utils/jsonValidator.js | Parse + sanitize AI JSON output |

---

Documentation generated by direct codebase analysis.
All file paths, functions, endpoints, schemas, and configs verified against actual source files.
