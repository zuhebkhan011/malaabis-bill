const jwt = require("jsonwebtoken");
const { AUTH_COOKIE_NAME, getAuthSecrets } = require("../config/authConfig");

function parseCookieHeader(cookieHeader = "") {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return cookies;

  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

function extractTokenFromRequest(req) {
  if (req.cookies && req.cookies[AUTH_COOKIE_NAME]) {
    return req.cookies[AUTH_COOKIE_NAME];
  }

  const authHeader = req.headers?.authorization || "";
  if (authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }

  return null;
}

function verifyTokenString(token) {
  const { jwtSecret } = getAuthSecrets();
  if (!jwtSecret) {
    throw new Error("JWT_SECRET is not configured on the server.");
  }
  return jwt.verify(token, jwtSecret);
}

function requireAuth(req, res, next) {
  const token = extractTokenFromRequest(req);
  if (!token) {
    return res.status(401).json({
      error: "Authentication required",
      message: "Unauthorized: please log in.",
    });
  }

  try {
    const decoded = verifyTokenString(token);
    req.user = {
      username: decoded.username,
      role: decoded.role || "admin",
    };
    return next();
  } catch (err) {
    return res.status(401).json({
      error: "Invalid or expired session",
      message: "Your session has expired. Please log in again.",
    });
  }
}

function socketAuthMiddleware(socket, next) {
  try {
    let token = socket.handshake?.auth?.token || null;

    if (!token && socket.handshake?.headers?.authorization) {
      const header = socket.handshake.headers.authorization;
      if (header.startsWith("Bearer ")) {
        token = header.slice(7).trim();
      }
    }

    if (!token && socket.handshake?.headers?.cookie) {
      const cookies = parseCookieHeader(socket.handshake.headers.cookie);
      token = cookies[AUTH_COOKIE_NAME] || null;
    }

    if (!token) {
      return next(new Error("Authentication required"));
    }

    const decoded = verifyTokenString(token);
    socket.user = {
      username: decoded.username,
      role: decoded.role || "admin",
    };
    return next();
  } catch (err) {
    return next(new Error("Invalid or expired authentication token"));
  }
}

module.exports = {
  requireAuth,
  socketAuthMiddleware,
  extractTokenFromRequest,
  parseCookieHeader,
};
