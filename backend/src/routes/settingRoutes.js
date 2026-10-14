const express = require("express");
const {
  getSettings,
  saveSettings,
  getAppUpdate,
  saveAppUpdate
} = require("../controllers/settingController");

const router = express.Router();

router.get("/app-update", getAppUpdate);
router.post("/app-update", saveAppUpdate);
router.get("/", getSettings);
router.post("/", saveSettings);

module.exports = router;
