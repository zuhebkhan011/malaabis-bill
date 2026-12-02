const crypto = require("crypto");
const bcrypt = require("bcryptjs");

const AUTH_COOKIE_NAME = "malaabis_token";
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";
const JWT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function getAuthSecrets() {
  return {
    adminUsername: (process.env.ADMIN_USERNAME || "").trim(),
    adminPasswordHash: (process.env.ADMIN_PASSWORD_HASH || "").trim(),
    jwtSecret: (process.env.JWT_SECRET || "").trim(),
  };
}

function getAllowedOrigins() {
  const configured = [
    process.env.FRONTEND_URL,
    process.env.CORS_ORIGINS,
  ]
    .filter(Boolean)
    .flatMap((val) => val.split(","))
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  // Capacitor native Android & iOS WebView origins
  const capacitorOrigins = [
    "https://localhost",
    "capacitor://localhost",
    "ionic://localhost",
  ];

  const devOrigins =
    process.env.NODE_ENV !== "production"
      ? [
          "http://localhost:5173",
          "http://127.0.0.1:5173",
          "http://localhost:4173",
          "http://127.0.0.1:4173",
        ]
      : [];

  return new Set([...configured, ...capacitorOrigins, ...devOrigins]);
}

function isOriginAllowed(origin) {
  // Allow non-browser clients (health checks, server-to-server, curl)
  if (!origin) return true;

  const cleanOrigin = origin.trim().replace(/\/+$/, "");
  const allowed = getAllowedOrigins();
  if (allowed.has(cleanOrigin)) return true;

  // In non-production mode, also allow local LAN Vite dev servers
  if (process.env.NODE_ENV !== "production") {
    if (/^http:\/\/(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)[0-9.]+:(5173|4173)$/.test(cleanOrigin)) {
      return true;
    }
  }

  return false;
}

function corsOriginHandler(origin, callback) {
  if (isOriginAllowed(origin)) {
    return callback(null, true);
  }
  return callback(new Error(`Origin not allowed by CORS: ${origin}`));
}

function timingSafeEqualString(a, b) {
  const bufA = Buffer.from(String(a), "utf8");
  const bufB = Buffer.from(String(b), "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

async function verifyAdminCredentials(username, password) {
  const { adminUsername, adminPasswordHash, jwtSecret } = getAuthSecrets();

  if (!adminUsername || !adminPasswordHash || !jwtSecret) {
    const err = new Error("Server authentication environment variables are not configured.");
    err.statusCode = 503;
    throw err;
  }

  const normalizedUser = String(username || "").trim();
  const rawPassword = String(password || "");

  const usernameMatches = timingSafeEqualString(normalizedUser, adminUsername);
  const passwordMatches = await bcrypt.compare(rawPassword, adminPasswordHash);

  return usernameMatches && passwordMatches;
}

module.exports = {
  AUTH_COOKIE_NAME,
  JWT_EXPIRES_IN,
  JWT_MAX_AGE_MS,
  getAuthSecrets,
  getAllowedOrigins,
  isOriginAllowed,
  corsOriginHandler,
  verifyAdminCredentials,
};
