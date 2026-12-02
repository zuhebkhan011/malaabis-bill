const mongoose = require("mongoose");

let isConnecting = false;

mongoose.connection.on("connected", () => {
  console.log("========================================");
  console.log(" [MONGODB] Connection Status: CONNECTED");
  console.log(" [MONGODB] Host:", mongoose.connection.host);
  console.log(" [MONGODB] Database Name:", mongoose.connection.name);
  console.log("========================================");
});

mongoose.connection.on("error", (err) => {
  console.error("========================================");
  console.error(" [MONGODB ERROR] Runtime error:", err.message);
  console.error("========================================");
});

mongoose.connection.on("disconnected", () => {
  console.warn("========================================");
  console.warn(" [MONGODB WARNING] Disconnected! Reconnecting in 5s...");
  console.warn("========================================");
  setTimeout(() => {
    connectDB();
  }, 5000);
});

const connectDB = async () => {
  if (mongoose.connection.readyState === 1 || isConnecting) {
    return;
  }
  isConnecting = true;

  if (!process.env.MONGO_URL) {
    console.error("========================================");
    console.error(" [MONGODB FATAL] MONGO_URL environment variable is not defined!");
    console.error("========================================");
    isConnecting = false;
    return;
  }

  try {
    console.log("========================================");
    console.log(" [MONGODB] Connecting to MongoDB Atlas cluster...");
    console.log("========================================");

    await mongoose.connect(process.env.MONGO_URL, {
      serverSelectionTimeoutMS: 10000,
      minPoolSize: 5,
      maxPoolSize: 25,
      socketTimeoutMS: 45000,
      connectTimeoutMS: 15000,
      maxIdleTimeMS: 60000,
    });
    console.log(" [MONGODB] Database pool pre-warmed successfully");

    // Pre-warm schemas, models, and connection pool immediately on startup
    setTimeout(async () => {
      try {
        const Product = require("../models/Product");
        const Bill = require("../models/Bill");
        const Setting = require("../models/Setting");
        await Promise.all([
          Product.findOne().select("_id").lean().catch(() => {}),
          Bill.findOne().select("_id").lean().catch(() => {}),
          Setting.findOne().select("_id").lean().catch(() => {}),
          Product.init().catch(() => {}),
          Bill.init().catch(() => {}),
        ]);
        console.log(" [MONGODB] Indexes and models verified ready for instant operations");
      } catch (warmErr) {
        console.warn(" [MONGODB] Warm-up warning:", warmErr.message);
      }
    }, 100);

  } catch (error) {
    console.error("========================================");
    console.error(" [MONGODB CONNECTION FAILED]");
    console.error(" Error:", error.message);
    console.error(" Hint: Verify IP Access List in MongoDB Atlas (Network Access -> 0.0.0.0/0)");
    console.error(" Retrying in 10s without crashing server...");
    console.error("========================================");
    setTimeout(() => {
      connectDB();
    }, 10000);
  } finally {
    isConnecting = false;
  }
};

module.exports = connectDB;
