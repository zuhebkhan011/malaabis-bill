# Malaabis Studio — Luxury POS & Studio Management System

[![Version](https://img.shields.io/badge/version-1.2.0-gold.svg)](https://github.com/zuhebkhan011/malaabis-bill)
[![Platform](https://img.shields.io/badge/platform-Web%20%7C%20Android%20%7C%20iOS-black.svg)](#cross-platform-support)
[![Node](https://img.shields.io/badge/node-%3E%3D18.0.0-green.svg)](https://nodejs.org/)
[![License](https://img.shields.io/badge/license-ISC-blue.svg)](LICENSE)

**Malaabis Studio** (*ملابس — "Clothing"*) is a high-performance, boutique Point of Sale (POS), real-time inventory engine, and AI-powered boutique operating system crafted specifically for luxury fashion designers and designer clothing studios.

Built with a unified cross-platform architecture, Malaabis runs smoothly in the browser, as a desktop application, and natively on mobile devices (Android & iOS).

---

## ✨ Key Features

### 🛍️ Smart POS Billing & Invoicing
- **Multi-size & Dress Variation Support:** Full tracking across standard, custom, and dress sizes (*Free Size, XS, S, M, L, XL, XXL, Custom*).
- **Item & Bill Level Discounts:** Seamless percentage or flat currency discounts with transparent invoice deduction breakdowns.
- **Instant Camera Barcode & QR Scanner:** Live camera scanning powered by Quagga2 with rapid SKU lookups.
- **Luxury A5 Invoices:** High-resolution A5 thermal and PDF invoices formatted with an elegant black-and-gold design aesthetic, scannable QR verification codes, and Code-128 barcodes.
- **WhatsApp Direct Sharing:** One-click invoice sharing to customer WhatsApp numbers with formatted order summaries.

### 🤖 AI Boutique Engine (Google Gemini Vision)
- **AI Purchase Invoice Extraction:** Upload paper or digital supplier invoices to extract line items, prices, quantities, and supplier details automatically using Gemini Vision OCR.
- **AI Store Assistant:** Conversational query engine for sales performance, stock status, and customer purchase histories.
- **Automated Reorder Recommendations:** Intelligent stock-depletion predictions and reorder insights.

### ⚡ Real-Time Multi-Device Sync & Offline Resilience
- **Socket.IO Live Events:** Instantaneous multi-terminal updates across inventory stocks, billing operations, and catalog updates.
- **Full Offline Billing:** Offline-first architecture backed by IndexedDB. Bills generated offline are queued and seamlessly synced when reconnection occurs.
- **Low-latency Database Layer:** Pre-warmed connection pooling and indexed MongoDB queries for rapid checkouts.

---

## 🏗️ Architecture & Tech Stack

```text
malaabis-bill/
├── backend/                  # Node.js + Express REST API & Socket.IO server
│   ├── src/
│   │   ├── config/           # MongoDB Atlas connection & pooling
│   │   ├── controllers/      # Billing, products, suppliers, AI OCR logic
│   │   ├── models/           # Mongoose schemas (Bill, Product, Supplier, etc.)
│   │   ├── routes/           # REST endpoints
│   │   └── services/         # Gemini Vision AI integration
│   └── tests/                # Automated regression & stability test suites
│
├── frontend/                 # React 19 + Vite SPA (Capacitor hybrid app)
│   ├── src/
│   │   ├── components/       # POS checkout, billing modals, invoice templates
│   │   ├── pages/            # NewBill, Inventory, SavedInvoices, Analytics, etc.
│   │   ├── services/         # PDF generator, offline sync, API client
│   │   └── utils/            # Pricing engines, formatters, barcode utilities
│   ├── android/              # Native Android wrapper (Capacitor)
│   └── ios/                  # Native iOS wrapper (Capacitor)
```

- **Frontend:** React 19, Vite, Tailwind CSS v4, Lucide Icons, Quagga2, jsPDF, html2canvas
- **Backend:** Node.js, Express 5, Mongoose 9, Socket.IO, Multer
- **Database:** MongoDB (Local or MongoDB Atlas)
- **AI / OCR:** Google Gemini 2.5 Flash / Vision API
- **Mobile Runtime:** Capacitor v8 (Android APK & iOS IPA)

---

## 🚀 Quick Start

### Prerequisites
- [Node.js](https://nodejs.org/) (v18 or newer recommended)
- [npm](https://www.npmjs.com/) (v9+)
- [MongoDB](https://www.mongodb.com/) (Local instance or MongoDB Atlas URI)

---

### 1. Clone the Repository
```bash
git clone https://github.com/zuhebkhan011/malaabis-bill.git
cd malaabis-bill
```

---

### 2. Configure Environment Variables

Create a `.env` file in the `backend/` directory:
```env
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/malaabis?retryWrites=true&w=majority
GEMINI_API_KEY=your_google_gemini_api_key_here
```

Create a `.env` file in the `frontend/` directory (optional for local development):
```env
VITE_API_URL=http://localhost:5000
```

---

### 3. Install Dependencies

#### Backend
```bash
cd backend
npm install
```

#### Frontend
```bash
cd ../frontend
npm install
```

---

### 4. Run the Application

#### One-Click Windows Launch
Double-click `run-windows.bat` in the project root, or execute:
```cmd
run-windows.bat
```

#### Manual Development Mode

**Terminal 1 — Backend:**
```bash
cd backend
npm run dev
# Server running at http://localhost:5000
```

**Terminal 2 — Frontend:**
```bash
cd frontend
npm run dev
# App running at http://localhost:5173
```

---

## 🧪 Testing

Run backend regression and pricing stability tests:
```bash
cd backend
node --test tests/new_bill_stability.test.js
node --test tests/full_stability_regression.test.js
```

---

## 📱 Mobile Platforms (Capacitor)

### Android
To build or open the Android project in Android Studio:
```bash
cd frontend
npm run build
npx cap sync android
npx cap open android
```
*Prebuilt APK binaries (`Malaabis-Studio.apk`) can be generated via `./build-apk.ps1`.*

### iOS
To sync and open the native iOS project:
```bash
cd frontend
npm run build
npx cap sync ios
npx cap open ios
```
*Refer to [ios.md](ios.md) for detailed sideloading and code-signing instructions.*

---

## 📄 License
This project is licensed under the [ISC License](LICENSE).
