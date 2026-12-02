const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const express = require("express");
const cookieParser = require("cookie-parser");
const bcrypt = require("bcryptjs");
const { Server } = require("socket.io");
const { io: ClientIO } = require("socket.io-client");

process.env.ADMIN_USERNAME = "malaabis";
process.env.ADMIN_PASSWORD_HASH = bcrypt.hashSync("malaabis1979", 10);
process.env.JWT_SECRET = "test-jwt-secret-for-auth-suite-only";
process.env.JWT_EXPIRES_IN = "7d";
process.env.FRONTEND_URL = "https://malaabis-studio.vercel.app";

const authRoutes = require("../src/routes/authRoutes");
const { requireAuth, socketAuthMiddleware } = require("../src/middleware/authMiddleware");
const { isOriginAllowed } = require("../src/config/authConfig");

test("Auth protection, rate limiting, CORS, and Socket.IO JWT verification", async (t) => {
  const app = express();
  app.use(cookieParser());
  app.use(express.json());

  app.get("/api/health", (req, res) => res.json({ status: "ok" }));
  app.use("/api/auth", authRoutes);

  app.get("/products", requireAuth, (req, res) => res.json([]));
  app.get("/bills", requireAuth, (req, res) => res.json([]));
  app.get("/settings", requireAuth, (req, res) => res.json({}));
  app.post("/ai-assistant/chat", requireAuth, (req, res) => res.json({ ok: true }));
  app.get("/uploads/sample.png", requireAuth, (req, res) => res.send("ok"));

  const server = http.createServer(app);
  const io = new Server(server);
  io.use(socketAuthMiddleware);
  io.on("connection", (socket) => {
    socket.emit("ready", { user: socket.user.username });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    await t.test("Public health endpoint stays accessible without token", async () => {
      const res = await fetch(`${baseUrl}/api/health`);
      assert.strictEqual(res.status, 200);
    });

    await t.test("All protected routes return 401 without token or cookie", async () => {
      for (const route of [
        { method: "GET", path: "/api/auth/me" },
        { method: "GET", path: "/products" },
        { method: "GET", path: "/bills" },
        { method: "GET", path: "/settings" },
        { method: "POST", path: "/ai-assistant/chat" },
        { method: "GET", path: "/uploads/sample.png" },
      ]) {
        const res = await fetch(`${baseUrl}${route.path}`, { method: route.method });
        assert.strictEqual(res.status, 401, `${route.method} ${route.path} must return 401`);
      }
    });

    await t.test("CORS allows configured frontend & Capacitor origins and blocks unknown origins", () => {
      assert.strictEqual(isOriginAllowed("https://malaabis-studio.vercel.app"), true);
      assert.strictEqual(isOriginAllowed("https://localhost"), true);
      assert.strictEqual(isOriginAllowed("capacitor://localhost"), true);
      assert.strictEqual(isOriginAllowed("https://evil-site.example.com"), false);
    });

    let validToken = "";
    let setCookieHeader = "";

    await t.test("Login succeeds with correct credentials, returns JWT and httpOnly cookie", async () => {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "malaabis", password: "malaabis1979" }),
      });
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.ok(data.token, "Login response must include JWT token");
      assert.strictEqual(data.user.username, "malaabis");
      validToken = data.token;

      setCookieHeader = res.headers.get("set-cookie") || "";
      assert.ok(setCookieHeader.includes("malaabis_token="), "Should set malaabis_token cookie");
      assert.ok(setCookieHeader.toLowerCase().includes("httponly"), "Cookie must be HttpOnly");
    });

    await t.test("Protected endpoints succeed with Bearer token or httpOnly cookie", async () => {
      const bearerRes = await fetch(`${baseUrl}/products`, {
        headers: { Authorization: `Bearer ${validToken}` },
      });
      assert.strictEqual(bearerRes.status, 200);

      const cookiePair = setCookieHeader.split(";")[0];
      const cookieRes = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Cookie: cookiePair },
      });
      assert.strictEqual(cookieRes.status, 200);
      const me = await cookieRes.json();
      assert.strictEqual(me.user.username, "malaabis");
    });

    await t.test("Socket.IO rejects unauthenticated connections and accepts valid JWT", async () => {
      await new Promise((resolve, reject) => {
        const badSocket = ClientIO(baseUrl, { reconnection: false });
        badSocket.on("connect", () => {
          badSocket.close();
          reject(new Error("Unauthenticated socket should not connect"));
        });
        badSocket.on("connect_error", () => {
          badSocket.close();
          resolve();
        });
      });

      await new Promise((resolve, reject) => {
        const goodSocket = ClientIO(baseUrl, {
          auth: { token: validToken },
          reconnection: false,
        });
        goodSocket.on("connect", () => {
          goodSocket.close();
          resolve();
        });
        goodSocket.on("connect_error", (err) => {
          goodSocket.close();
          reject(err);
        });
      });
    });

    await t.test("Login rejects wrong password and enforces 5 attempts / 15 min rate limit", async () => {
      for (let i = 0; i < 4; i++) {
        const res = await fetch(`${baseUrl}/api/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: "malaabis", password: "wrong-password" }),
        });
        assert.strictEqual(res.status, 401);
      }
      // 6th request from same IP (1 valid + 4 invalid = 5, 6th triggers 429)
      const limitedRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "malaabis", password: "wrong-password" }),
      });
      assert.strictEqual(limitedRes.status, 429);
    });
  } finally {
    io.close();
    server.close();
  }
});
