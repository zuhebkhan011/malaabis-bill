const express = require("express");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const {
  AUTH_COOKIE_NAME,
  JWT_EXPIRES_IN,
  JWT_MAX_AGE_MS,
  getAuthSecrets,
  verifyAdminCredentials,
} = require("../config/authConfig");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 attempts per 15 minutes per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too many login attempts",
    message: "Too many login attempts from this IP. Please try again after 15 minutes.",
  },
});

function getCookieOptions() {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    maxAge: JWT_MAX_AGE_MS,
    path: "/",
  };
}

router.post("/login", loginLimiter, async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password || typeof username !== "string" || typeof password !== "string") {
      return res.status(400).json({
        error: "Missing credentials",
        message: "Username and password are required.",
      });
    }

    const isValid = await verifyAdminCredentials(username, password);
    if (!isValid) {
      return res.status(401).json({
        error: "Invalid credentials",
        message: "Invalid username or password.",
      });
    }

    const { adminUsername, jwtSecret } = getAuthSecrets();
    const userPayload = { username: adminUsername, role: "admin" };
    const token = jwt.sign(userPayload, jwtSecret, { expiresIn: JWT_EXPIRES_IN });

    res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());
    return res.json({
      token,
      user: userPayload,
      expiresIn: JWT_EXPIRES_IN,
    });
  } catch (err) {
    const status = err.statusCode || 500;
    console.error("[Auth] Login error:", err.message);
    return res.status(status).json({
      error: status === 503 ? "Auth not configured" : "Login failed",
      message: err.message || "Authentication service error.",
    });
  }
});

router.post("/logout", (req, res) => {
  const { maxAge, ...clearOpts } = getCookieOptions();
  res.clearCookie(AUTH_COOKIE_NAME, clearOpts);
  return res.json({ ok: true, message: "Logged out successfully." });
});

router.get("/me", requireAuth, (req, res) => {
  return res.json({ user: req.user });
});

module.exports = router;
