
const express = require("express");
const mongoose = require("mongoose");

const Item = require("../models/Item");
const PurchaseRequest = require("../models/PurchaseRequest");
const { protect } = require("../middleware/authMiddleware");
const upload = require("../middleware/upload");
const router = express.Router();


// GET MY ACTIVE LISTINGS
router.get("/my", protect, async function (req, res) {
    try {
        const items = await Item.find({
            user: req.user._id,
            isDeleted: false
        }).sort({ createdAt: -1 });

        res.status(200).json({
            message: "Your items fetched successfully",
            items
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});


// GET ALL AVAILABLE MARKETPLACE ITEMS
router.get("/", async function (req, res) {
    try {
        const items = await Item.find({
            isDeleted: false,
            status: "Available"
        })
            .populate("user", "name role isOnline")
            .sort({ createdAt: -1 });

        res.status(200).json({
            message: "Items fetched successfully",
            items
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});


// ADD NEW ITEM
router.post("/", protect, upload.single("image"), async function (req, res) {
    try {
        const {
            name,
            category,
            description,
            price,
            location
        } = req.body;

        if (
            typeof name !== "string" ||
            !name.trim() ||
            typeof category !== "string" ||
            !category.trim() ||
            typeof description !== "string" ||
            !description.trim() ||
            typeof location !== "string" ||
            !location.trim() ||
            price === undefined ||
            !Number.isFinite(Number(price)) ||
            Number(price) < 0
        ) {
            return res.status(400).json({
                message: "Please provide valid listing details."
            });
        }

       const newItem = new Item({
    name: name.trim(),
    category: category.trim(),
    description: description.trim(),
    price: Number(price),
    location: location.trim(),
    image: req.file ? `/uploads/${req.file.filename}` : "",
    user: req.user._id
});
        const savedItem = await newItem.save();

        res.status(201).json({
            message: "Item listed successfully",
            item: savedItem
        });

    } catch (error) {
        res.status(400).json({
            message: error.message
        });
    }
});


// EDIT MY ITEM
router.put("/:id", protect, async function (req, res) {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                message: "Invalid item ID."
            });
        }

        const {
            name,
            category,
            description,
            price,
            location
        } = req.body;

        if (
            typeof name !== "string" ||
            !name.trim() ||
            typeof category !== "string" ||
            !category.trim() ||
            typeof description !== "string" ||
            !description.trim() ||
            typeof location !== "string" ||
            !location.trim() ||
            price === undefined ||
            !Number.isFinite(Number(price)) ||
            Number(price) < 0
        ) {
            return res.status(400).json({
                message: "Please provide valid listing details."
            });
        }

        const item = await Item.findOne({
            _id: req.params.id,
            user: req.user._id,
            isDeleted: false
        });

        if (!item) {
            return res.status(404).json({
                message: "Item not found or access denied."
            });
        }

        if (item.status === "Sold") {
            return res.status(400).json({
                message: "Sold items cannot be edited."
            });
        }

        if (item.status === "Reserved") {
            return res.status(400).json({
                message: "Reserved items cannot be edited."
            });
        }

        item.name = name.trim();
        item.category = category.trim();
        item.description = description.trim();
        item.price = Number(price);
        item.location = location.trim();

        await item.save();

        res.status(200).json({
            message: "Listing updated successfully",
            item
        });

    } catch (error) {
        res.status(400).json({
            message: error.message
        });
    }
});


// SOFT DELETE MY ITEM
// Sold items can also be deleted.
router.delete("/:id", protect, async function (req, res) {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                message: "Invalid item ID."
            });
        }

        const item = await Item.findOne({
            _id: req.params.id,
            user: req.user._id,
            isDeleted: false
        });

        if (!item) {
            return res.status(404).json({
                message: "Item not found or access denied."
            });
        }

        // Do not hide an item while a purchase is accepted
        // but not yet completed.
        if (item.status === "Reserved") {
            const activeRequest = await PurchaseRequest.findOne({
                item: item._id,
                status: "Accepted"
            });

            if (activeRequest) {
                return res.status(400).json({
                    message: "This item has an active purchase. Complete or cancel the purchase before deleting it."
                });
            }
        }

        item.isDeleted = true;
        item.deletedAt = new Date();

        await item.save();

        res.status(200).json({
            message: "Listing removed successfully. Purchase and chat history have been preserved."
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});


// UPDATE ITEM STATUS
router.patch("/:id/status", protect, async function (req, res) {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({
                message: "Invalid item ID."
            });
        }

        const allowedTransitions = {
            Available: ["Reserved", "Sold"],
            Reserved: ["Available", "Sold"],
            Sold: []
        };

        const item = await Item.findOne({
            _id: req.params.id,
            user: req.user._id,
            isDeleted: false
        });

        if (!item) {
            return res.status(404).json({
                message: "Item not found or access denied."
            });
        }

        const newStatus = req.body.status;

        if (
            !allowedTransitions[item.status]?.includes(newStatus)
        ) {
            return res.status(400).json({
                message: "Invalid status transition."
            });
        }

        item.status = newStatus;

        await item.save();

        res.status(200).json({
            message: "Item status updated successfully",
            item
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

module.exports = router;
