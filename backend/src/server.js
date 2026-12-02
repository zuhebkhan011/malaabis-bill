require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const http = require("http");
const { Server } = require("socket.io");
const mongoose = require("mongoose");
const path = require("path");
const fs = require("fs");

const connectDB = require("./config/db");
const { corsOriginHandler } = require("./config/authConfig");
const { requireAuth, socketAuthMiddleware } = require("./middleware/authMiddleware");

const authRoutes = require("./routes/authRoutes");
const productRoutes = require("./routes/productRoutes");
const billRoutes = require("./routes/billRoutes");
const reportRoutes = require("./routes/reportRoutes");
const settingRoutes = require("./routes/settingRoutes");
const aiImportRoutes = require("./routes/aiImportRoutes");
const aiAssistantRoutes = require("./routes/aiAssistantRoutes");
const aiOSRoutes = require("./routes/aiOSRoutes");
const { getAppUpdate } = require("./controllers/settingController");

const app = express();
app.set("trust proxy", 1); // Required behind Render proxy for accurate IP rate-limiting & secure cookies

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: corsOriginHandler,
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE"],
  },
});

io.use(socketAuthMiddleware);

connectDB();

// Ensure uploads folder exists
const uploadsDir = path.join(__dirname, "../uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);
app.use(
  cors({
    origin: corsOriginHandler,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use(cookieParser());
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Pass Socket.IO instance to all HTTP routes/controllers
app.use((req, res, next) => {
  req.io = io;
  next();
});

const getHealthStatus = () => {
  const isConnected = mongoose.connection.readyState === 1;
  const dbStatus = isConnected ? "connected" : "disconnected";
  const now = new Date().toISOString();
  return {
    status: isConnected ? "ok" : "degraded",
    db: dbStatus,
    time: now,
    database: {
      status: dbStatus,
      readyState: mongoose.connection.readyState,
      connected: isConnected,
    },
    serverTime: now,
    uptime: Math.floor(process.uptime()),
    version: require("../package.json").version || "1.0.0",
  };
};

// ── Public Endpoints (Health & Auth Login/Logout ONLY) ────────────────────────
app.get("/api/health", (req, res) => {
  res.json(getHealthStatus());
});

app.get("/health", (req, res) => {
  res.json(getHealthStatus());
});

app.get("/", (req, res) => {
  res.json({ message: "Malaabis Studio API is running" });
});

app.get("/favicon.ico", (req, res) => {
  res.status(204).end();
});

app.use("/api/auth", authRoutes);

// ── Protected Endpoints (Require Valid JWT Cookie or Bearer Token) ────────────
app.use("/uploads", requireAuth, express.static(uploadsDir));
app.use("/products", requireAuth, productRoutes);
app.use("/bills", requireAuth, billRoutes);
app.use("/reports", requireAuth, reportRoutes);
app.use("/settings", requireAuth, settingRoutes);
app.use("/ai-import", requireAuth, aiImportRoutes);
app.use("/ai-assistant", requireAuth, aiAssistantRoutes);
app.use("/ai-assistant/os", requireAuth, aiOSRoutes);

app.get("/version", requireAuth, getAppUpdate);

app.get("/download/apk", requireAuth, (req, res) => {
  const rootDir = path.resolve(__dirname, "../../");
  const releaseApk = path.resolve(rootDir, "Malaabis-Studio-Release.apk");
  const fallbackApk = path.resolve(rootDir, "Malaabis-Studio.apk");
  const targetApk = fs.existsSync(releaseApk) ? releaseApk : fs.existsSync(fallbackApk) ? fallbackApk : null;

  if (targetApk) {
    try {
      const stat = fs.statSync(targetApk);
      res.setHeader("Content-Disposition", 'attachment; filename="Malaabis-Studio.apk"');
      res.setHeader("Content-Type", "application/vnd.android.package-archive");
      res.setHeader("Content-Length", stat.size);
      const stream = fs.createReadStream(targetApk);
      stream.on("error", () => {
        if (!res.headersSent) {
          res.redirect("https://github.com/zuhebkhan011/malaabis-bill/releases/latest");
        }
      });
      return stream.pipe(res);
    } catch {
      return res.redirect("https://github.com/zuhebkhan011/malaabis-bill/releases/latest");
    }
  }

  return res.redirect("https://github.com/zuhebkhan011/malaabis-bill/releases/latest");
});

app.get("/users", requireAuth, (req, res) => {
  res.json([req.user]);
});

// CORS error handler
app.use((err, req, res, next) => {
  if (err && err.message && err.message.startsWith("Origin not allowed by CORS")) {
    return res.status(403).json({ error: "CORS policy violation" });
  }
  return next(err);
});

io.on("connection", (socket) => {
  console.log(`Authenticated device connected: ${socket.id} (${socket.user?.username || "admin"})`);
  socket.on("disconnect", () => {
    console.log(`Device disconnected: ${socket.id}`);
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server is running on port ${PORT} (protected mode)`);
});
