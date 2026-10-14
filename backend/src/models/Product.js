const mongoose = require("mongoose");

const productSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
    },
    price: {
        type: Number,
        required: true,
    },
    stock: {
        type: Number,
        required: true,
    },
    category: {
        type: String,
        default: "UNSTITCHED"
    },
    sku: {
        type: String,
    },
    barcode: {
        type: String,
    },
    brand: {
        type: String,
    },
    supplier: {
        type: String,
    },
    size: {
        type: String,
        default: "Free Size",
        trim: true
    },
    mrp: {
        type: Number,
        default: 0
    },
    discount: {
        type: Number,
        default: 0
    },
    discountType: {
        type: String,
        enum: ["none", "flat", "fixed", "percent", "percentage"],
        default: "none"
    },
    purchasePrice: {
        type: Number,
        default: 0
    },
    cost: {
        type: Number,
        default: 0
    },
    imageUrl: {
        type: String,
    },
    images: [String],
    status: {
        type: String,
        enum: ["active", "draft"],
        default: "active"
    }
});

module.exports = mongoose.model("Product", productSchema);