
const express = require("express");
const Item = require("../models/Item");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

/* GET MY ITEMS */

router.get("/my", protect, async function (req, res) {
    try {
        const items = await Item.find({
            user: req.user._id
        }).sort({ createdAt: -1 });

        res.status(200).json({
            message: "Your items fetched successfully",
            items
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

/* GET ALL ITEMS */

router.get("/", async function (req, res) {
    try {
        const items = await Item.find().sort({ createdAt: -1 });

        res.status(200).json({
            message: "Items fetched successfully",
            items
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

/* ADD NEW ITEM */

router.post("/", protect, async function (req, res) {
    try {
        const newItem = new Item({
            name: req.body.name,
            category: req.body.category,
            description: req.body.description,
            price: req.body.price,
            location: req.body.location,
            user: req.user._id
        });

        const savedItem = await newItem.save();

        res.status(201).json({
            message: "Item listed successfully",
            item: savedItem
        });
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

/* EDIT MY ITEM */

router.put("/:id", protect, async function (req, res) {
    try {
        const { name, category, description, price, location } = req.body;

        if (
            !name?.trim() ||
            !category?.trim() ||
            !description?.trim() ||
            !location?.trim() ||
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
            user: req.user._id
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
        res.status(400).json({ message: error.message });
    }
});

/* DELETE MY ITEM */

router.delete("/:id", protect, async function (req, res) {
    try {
        const item = await Item.findOne({
            _id: req.params.id,
            user: req.user._id
        });

        if (!item) {
            return res.status(404).json({
                message: "Item not found or access denied."
            });
        }

        if (item.status === "Sold") {
            return res.status(400).json({
                message: "Sold items cannot be deleted."
            });
        }

        await item.deleteOne();

        res.status(200).json({
            message: "Listing deleted successfully."
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

/* UPDATE ITEM STATUS */

router.patch("/:id/status", protect, async function (req, res) {
    try {
        const allowedTransitions = {
            Available: ["Reserved", "Sold"],
            Reserved: ["Available", "Sold"],
            Sold: []
        };

        const item = await Item.findOne({
            _id: req.params.id,
            user: req.user._id
        });

        if (!item) {
            return res.status(404).json({
                message: "Item not found or access denied."
            });
        }

        const newStatus = req.body.status;

        if (!allowedTransitions[item.status]?.includes(newStatus)) {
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
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;
