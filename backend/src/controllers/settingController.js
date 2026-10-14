const Setting = require("../models/Setting");

const getSettings = async (req, res) => {
  try {
    const list = await Setting.find();
    const settings = {};
    list.forEach(s => {
      settings[s.key] = s.value;
    });
    // Ensure default settings exist if not set
    if (settings.manualItemMode === undefined) {
      settings.manualItemMode = "A"; // default: Option A: do not affect stock
    }
    res.json(settings);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const saveSettings = async (req, res) => {
  try {
    const updates = req.body || {};
    const results = {};

    for (const key of Object.keys(updates)) {
      const val = updates[key];
      const doc = await Setting.findOneAndUpdate(
        { key },
        { value: val },
        { upsert: true, new: true }
      );
      results[key] = doc.value;
    }

    if (req.io) {
      req.io.emit("settings-updated", results);
    }

    res.json(results);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const DEFAULT_APP_UPDATE = {
  version: "1.2.0",
  minimumSupportedVersion: "1.0.0",
  updateRequired: false,
  releaseNotes: [
    "Complete dress size tracking across inventory, cart, and invoices",
    "Transparent item-level discount breakdown per dress",
    "Crash fixes and stability hardening across all devices",
    "High-speed barcode & QR code camera scanner resilience",
    "Independent invoice uniqueness guarantee and auto-reset"
  ],
  androidUrl: "/download/apk",
  iosUrl: "https://github.com/zuhebkhan011/malaabis-bill/releases/latest",
  webUrl: "/"
};

const getAppUpdate = async (req, res) => {
  try {
    const doc = await Setting.findOne({ key: "appUpdate" });
    if (!doc || !doc.value) {
      return res.json(DEFAULT_APP_UPDATE);
    }
    const val = typeof doc.value === "string" ? JSON.parse(doc.value) : doc.value;
    const merged = { ...DEFAULT_APP_UPDATE, ...val };

    // Normalize unreachable placeholder URLs if previously saved
    if (merged.androidUrl && merged.androidUrl.includes("malaabis.com/download")) {
      merged.androidUrl = DEFAULT_APP_UPDATE.androidUrl;
    }
    if (merged.webUrl && merged.webUrl === "https://malaabis.com") {
      merged.webUrl = DEFAULT_APP_UPDATE.webUrl;
    }

    res.json(merged);
  } catch (error) {
    console.error("Error fetching app update configuration:", error);
    res.json(DEFAULT_APP_UPDATE); // Fallback safely to prevent crashing client
  }
};

const saveAppUpdate = async (req, res) => {
  try {
    const updateData = req.body || {};
    const doc = await Setting.findOneAndUpdate(
      { key: "appUpdate" },
      { value: updateData },
      { upsert: true, new: true }
    );

    if (req.io) {
      req.io.emit("app-update-available", doc.value);
    }

    res.json(doc.value);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

module.exports = {
  getSettings,
  saveSettings,
  getAppUpdate,
  saveAppUpdate
};
