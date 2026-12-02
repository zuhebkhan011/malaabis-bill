# Malaabis Studio — Project Map, Auth, PWA & Deployment Setup

## Repository Overview

```text
malaabis-bill/
├── backend/                     # Node.js + Express 5 + Mongoose 9 + Socket.IO API (Render)
│   ├── src/
│   │   ├── config/
│   │   │   ├── authConfig.js    # Bcrypt credential check, JWT/cookie constants, strict CORS origins
│   │   │   └── db.js            # MongoDB Atlas connection & pooling
│   │   ├── middleware/
│   │   │   └── authMiddleware.js # requireAuth (REST) & socketAuthMiddleware (Socket.IO)
│   │   ├── routes/
│   │   │   ├── authRoutes.js    # POST /api/auth/login (rate-limited), /logout, GET /me
│   │   │   └── ...              # Protected business routes (products, bills, reports, settings, ai-*)
│   │   └── server.js            # Helmet, strict CORS, cookie-parser, public health + protected routes
│   ├── tests/                   # auth_protection, new_bill_stability, socket_live_sync
│   └── .env.example             # Backend environment variable template
├── frontend/                    # React 19 + Vite 8 + Tailwind CSS v4 + vite-plugin-pwa + Capacitor 8
│   ├── public/
│   │   ├── apple-touch-icon.png # 180x180 opaque iOS Safari Home Screen icon
│   │   ├── icons/               # 192x192, 512x512, and 512x512 maskable PWA icons
│   │   └── _redirects           # Netlify SPA rewrite fallback
│   ├── src/
│   │   ├── components/
│   │   │   ├── barcode/         # BarcodeLabel, BarcodeSheetModal, BarcodePrintPreview, BarcodeScanner
│   │   │   ├── billing/         # ItemDiscountModal, PriceOverrideModal, CountryPhoneInput
│   │   │   ├── invoice/         # InvoiceTemplate, InvoicePreviewModal, InvoicePDF
│   │   │   ├── layout/          # AppShell, GlobalSearchModal
│   │   │   ├── sync/            # SyncStatusModal
│   │   │   └── ProductImage.jsx # Authenticated blob loader for /uploads/* images
│   │   ├── pages/               # Login (JWT-backed), Dashboard, NewBill, Inventory, SavedInvoices, Reports, Settings
│   │   ├── services/            # authService (authFetch + session), apiConfig, billingApi, productApi, reportsApi, ai*, offlineService
│   │   └── utils/               # pricing, barcodeSheet, offlineSync, platformActions
│   ├── android/                 # Native Capacitor 8 Android project (com.malaabis.pos)
│   ├── ios/                     # Regenerated Capacitor 8 iOS project (com.malaabis.pos, SPM)
│   ├── vercel.json              # Vercel SPA rewrites & manifest/SW cache headers
│   ├── vite.config.js           # Vite + Tailwind + VitePWA (app-shell precache, NetworkOnly APIs)
│   ├── .env.example             # Frontend VITE_API_URL template
│   └── capacitor.config.json    # Shared Capacitor configuration (Android + iOS)
├── .github/workflows/
│   └── ios-build.yml            # macOS CI workflow building unsigned IPA
├── build-apk.ps1                # Windows Android APK build script
├── PROJECT_GUIDE.md             # Full architecture & developer guide
├── PROJECT_MAP.md               # Project map, auth, PWA & deployment notes
└── ios.md                       # Detailed iOS sideloading & signing guide
```

---

## Authentication & Security Architecture

### 1. Backend Protection (`backend/src/server.js`)
- **Public Endpoints Only**:
  - `GET /`, `GET /health`, `GET /api/health`
  - `POST /api/auth/login` (protected by `express-rate-limit`: 5 attempts / 15 min per IP)
  - `POST /api/auth/logout`
- **Protected Endpoints (`requireAuth` middleware)**:
  - `GET /api/auth/me`
  - `/products`, `/bills`, `/reports`, `/settings`, `/ai-import`, `/ai-assistant`, `/ai-assistant/os`, `/uploads`, `/version`, `/download/apk`, `/users`
- **Socket.IO Protection (`socketAuthMiddleware`)**:
  - Verifies JWT from `socket.handshake.auth.token`, `Authorization` header, or `malaabis_token` cookie before allowing real-time live sync connections.
- **Security Headers & Strict CORS**:
  - `helmet` enabled (`crossOriginResourcePolicy: "cross-origin"` so Vercel frontend can render protected `/uploads/` blobs).
  - `app.set("trust proxy", 1)` for Render reverse-proxy IP rate limiting and `Secure` cookies.
  - `cors` allows `FRONTEND_URL` / `CORS_ORIGINS` plus Capacitor origins (`https://localhost`, `capacitor://localhost`, `ionic://localhost`) and local dev origins when `NODE_ENV !== "production"`.
- **Dual Token + HttpOnly Cookie Delivery**:
  - `POST /api/auth/login` sets an `HttpOnly` cookie (`malaabis_token`, `SameSite=None; Secure` in production, 7-day expiry) AND returns `{ token, user }` in JSON.
  - Sending `Authorization: Bearer <token>` alongside `credentials: "include"` ensures cross-domain auth works reliably on iPhone Safari PWA (where ITP blocks third-party cookies) and Capacitor Android/iOS, while still supporting `HttpOnly` cookies.

### 2. Frontend Session & API Integration (`frontend/src/services/authService.js`)
- `Login.jsx` posts credentials to `POST /api/auth/login`; no credentials or secrets are stored in frontend source code.
- All frontend services (`billingApi`, `productApi`, `reportsApi`, `aiAssistantService`, `aiOSService`, `purchaseImportService`, `appUpdateService`, `offlineService`, `ProductImage`) use `authFetch()` / `getAuthToken()`.
- Any HTTP `401` triggers `malaabis_auth_unauthorized`, clears session state, and immediately returns to `Login.jsx`.
- Offline POS continues to work for an already-authenticated session if the locally stored JWT has not reached its `exp` timestamp.

### 3. Secrets & Gemini Proxy
- `GEMINI_API_KEY`, `MONGO_URL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, and `JWT_SECRET` live strictly in backend environment variables (`backend/.env` locally, Render Dashboard in production).
- Gemini Vision OCR (`/ai-import/analyze`) and AI Assistant (`/ai-assistant/chat`) are proxied through the authenticated Express backend; zero API keys exist in the Vite `dist/` bundle.

---

## PWA Setup (iPhone Safari + Web)

- Configured via `vite-plugin-pwa` in `frontend/vite.config.js`:
  - Manifest: `manifest.webmanifest` (`name: "Malaabis Studio"`, `short_name: "Malaabis"`, `display: "standalone"`, `start_url: "/"`, `theme_color: "#131313"`, `background_color: "#131313"`).
  - Icons: `apple-touch-icon.png` (180×180), `icons/icon-192x192.png`, `icons/icon-512x512.png`, and `icons/icon-maskable-512x512.png`.
  - Service Worker (`sw.js`): precaches the static app shell (`js`, `css`, `html`, `icons`, `svg`, `woff2`) for instant launch, and enforces `NetworkOnly` on all API/Render/upload endpoints so authenticated API data is never cached in the Service Worker cache.
  - Registered only on web browsers (`!Capacitor.isNativePlatform()`) in `frontend/src/main.jsx`.
- `frontend/index.html` includes iOS PWA meta tags (`apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style="black-translucent"`, `apple-mobile-web-app-title`, `viewport-fit=cover`) with CSS `env(safe-area-inset-*)` utilities in `frontend/src/index.css`.

---

## Deployment Configuration

- **Backend (Render)**: `https://malaabis-bill.onrender.com`
  - Required env vars: `NODE_ENV=production`, `MONGO_URL`, `GEMINI_API_KEY`, `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, `JWT_SECRET`, `JWT_EXPIRES_IN=7d`, `FRONTEND_URL`, `CORS_ORIGINS`.
- **Frontend (Vercel / Netlify)**:
  - Root Directory: `frontend`
  - Build Command: `npm run build` | Output Directory: `dist`
  - Env var: `VITE_API_URL=https://malaabis-bill.onrender.com`
  - SPA routing handled by `frontend/vercel.json` (Vercel) and `frontend/public/_redirects` (Netlify).

---

## iOS Native App Notes (Capacitor 8.3.4)

- Bundle ID: `com.malaabis.pos` | App Name: `Malaabis` | Version: `1.3.0` (Build `4`) | Deployment Target: `15.0+`
- Active SPM plugins: `@capacitor/browser` (`8.0.5`), `@capacitor/filesystem` (`8.1.2`), `@capacitor/share` (`8.0.1`)
- Permissions configured in `frontend/ios/App/App/Info.plist` (`NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`, `NSPhotoLibraryAddUsageDescription`, `ITSAppUsesNonExemptEncryption: false`).
- CI build workflow: `.github/workflows/ios-build.yml` (`macos-latest`, outputs unsigned `.ipa` artifact `Malaabis-Studio-iOS-Unsigned-IPA`, with commented signed/TestFlight template).
