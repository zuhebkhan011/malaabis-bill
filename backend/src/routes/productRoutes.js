
const express = require('express');

const router = express.Router();
const Product = require("../models/Product");

const { getProducts, getProductByBarcode, createProduct, updateProduct, deleteProduct, systemResetDatabase, clearCatalog } = require("../controllers/productController");


router.get("/", getProducts);
router.get("/barcode/:code", getProductByBarcode);
router.post("/", createProduct);
router.delete("/catalog/clear", clearCatalog);
router.post("/catalog/clear", clearCatalog);
router.post("/system-reset-database", systemResetDatabase);
router.put("/:id", updateProduct);
router.delete("/:id", deleteProduct);

module.exports = router;