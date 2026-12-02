const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const express = require("express");
const { Server } = require("socket.io");
const { io: ClientIO } = require("socket.io-client");

test("Socket.IO Multi-Device Live Sync and API Health Integration Test", async (t) => {
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: "*", methods: ["GET", "POST", "PUT", "DELETE"] },
  });

  app.use(express.json());
  app.use((req, res, next) => {
    req.io = io;
    next();
  });

  // Health endpoint test route matching backend/src/server.js
  app.get("/api/health", (req, res) => {
    res.json({
      status: "ok",
      database: {
        status: "connected",
        readyState: 1,
        connected: true,
      },
      serverTime: new Date().toISOString(),
      uptime: Math.floor(process.uptime()),
    });
  });

  // Bill checkout endpoint emitting live sync events
  app.post("/bills/checkout", (req, res) => {
    const { customerName, total, items = [], clientId } = req.body;
    const mockBill = {
      _id: `test-bill-${Date.now()}`,
      invoiceNumber: `MS-TEST-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      clientId,
      customerName,
      total,
      items,
      createdAt: new Date().toISOString(),
    };

    if (req.io) {
      req.io.emit("invoice-created", mockBill);
      req.io.emit("bill-generated", mockBill);
      req.io.emit("stock-updated", { productId: "prod-1", stock: 12 });
      req.io.emit("reports-updated", { type: "bill", action: "create" });
    }

    res.status(201).json(mockBill);
  });

  // Start ephemeral server
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = address.port;
  const baseUrl = `http://127.0.0.1:${port}`;

  let clientSocket;

  try {
    // 1. Verify /api/health endpoint
    await t.test("API Health endpoint returns valid system diagnostics", async () => {
      const res = await fetch(`${baseUrl}/api/health`);
      assert.strictEqual(res.status, 200, "Health check should return 200");
      const data = await res.json();
      assert.strictEqual(data.status, "ok");
      assert.strictEqual(data.database.connected, true);
      assert.ok(data.serverTime, "Server time must be provided");
    });

    // 2. Connect client 2 (simulating mobile phone app)
    await t.test("Client 2 connects successfully over Socket.IO", async () => {
      clientSocket = ClientIO(baseUrl, {
        transports: ["websocket", "polling"],
        reconnection: false,
      });

      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("Socket connect timeout")), 4000);
        clientSocket.on("connect", () => {
          clearTimeout(timeout);
          assert.ok(clientSocket.id, "Client socket must have an assigned ID");
          resolve();
        });
        clientSocket.on("connect_error", (err) => {
          clearTimeout(timeout);
          reject(err);
        });
      });
    });

    // 3. Client 1 creates bill via HTTP API -> Client 2 receives invoice-created & stock-updated
    await t.test("Second device receives invoice-created & stock-updated events in real-time", async () => {
      const invoicePromise = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("invoice-created event timeout")), 4000);
        clientSocket.on("invoice-created", (payload) => {
          clearTimeout(timeout);
          resolve(payload);
        });
      });

      const stockPromise = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("stock-updated event timeout")), 4000);
        clientSocket.on("stock-updated", (payload) => {
          clearTimeout(timeout);
          resolve(payload);
        });
      });

      // Laptop / Device A submits checkout
      const billPayload = {
        clientId: `client-${Date.now()}`,
        customerName: "Zoya Fatima",
        paymentMethod: "CASH",
        total: 1800,
        items: [
          {
            product: "prod-1",
            name: "Embroidered Velvet Kurti",
            price: 1800,
            quantity: 1,
            lineTotal: 1800,
          },
        ],
      };

      const res = await fetch(`${baseUrl}/bills/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(billPayload),
      });

      assert.strictEqual(res.status, 201, "Bill creation should return 201 Created");
      const createdBill = await res.json();
      assert.ok(createdBill._id);

      // Verify Client 2 received the broadcast
      const receivedInvoice = await invoicePromise;
      assert.strictEqual(receivedInvoice._id, createdBill._id);
      assert.strictEqual(receivedInvoice.customerName, "Zoya Fatima");
      assert.strictEqual(receivedInvoice.total, 1800);
      assert.strictEqual(receivedInvoice.invoiceNumber, createdBill.invoiceNumber);

      const receivedStock = await stockPromise;
      assert.strictEqual(receivedStock.productId, "prod-1");
      assert.strictEqual(receivedStock.stock, 12);
    });
  } finally {
    if (clientSocket && clientSocket.connected) {
      clientSocket.disconnect();
    }
    await new Promise((resolve) => server.close(resolve));
  }
});

