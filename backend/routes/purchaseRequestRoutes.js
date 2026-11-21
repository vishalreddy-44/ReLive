const express = require("express");
const PurchaseRequest = require("../models/PurchaseRequest");
const Item = require("../models/Item");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

/* =========================
   CREATE PURCHASE REQUEST
========================= */

router.post("/", protect, async function (req, res) {
    try {
        const { itemId, message } = req.body;

        if (!itemId) {
            return res.status(400).json({
                message: "Item ID is required."
            });
        }

        const item = await Item.findById(itemId);

        if (!item) {
            return res.status(404).json({
                message: "Item not found."
            });
        }

        if (item.user.equals(req.user._id)) {
            return res.status(400).json({
                message: "You cannot send a purchase request for your own item."
            });
        }

        if (item.status !== "Available") {
            return res.status(400).json({
                message: "This item is no longer available."
            });
        }

        const existingRequest = await PurchaseRequest.findOne({
            item: itemId,
            buyer: req.user._id,
            status: "Pending"
        });

        if (existingRequest) {
            return res.status(400).json({
                message: "You already have a pending request for this item."
            });
        }

        const purchaseRequest = new PurchaseRequest({
            item: itemId,
            buyer: req.user._id,
            seller: item.user,
            message: message || ""
        });

        await purchaseRequest.save();

        res.status(201).json({
            message: "Purchase request sent successfully.",
            purchaseRequest
        });
    } catch (error) {
        res.status(500).json({
            message: "Failed to send purchase request.",
            error: error.message
        });
    }
});


/* =========================
   GET MY PURCHASE REQUESTS
========================= */

router.get("/my", protect, async function (req, res) {
    try {
        const requests = await PurchaseRequest.find({
            $or: [
                { buyer: req.user._id },
                { seller: req.user._id }
            ]
        })
            .populate("item")
            .populate("buyer", "name email")
            .populate("seller", "name email")
            .sort({ createdAt: -1 });

        res.status(200).json({
            message: "Purchase requests fetched successfully.",
            requests
        });
    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch purchase requests.",
            error: error.message
        });
    }
});


/* =========================
   UPDATE PURCHASE REQUEST STATUS
========================= */

router.patch("/:id/status", protect, async function (req, res) {
    try {
        const { status } = req.body;

        const allowedStatuses = [
            "Accepted",
            "Rejected",
            "Cancelled",
            "Completed"
        ];

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                message: "Invalid status."
            });
        }

        const request = await PurchaseRequest.findById(req.params.id);

        if (!request) {
            return res.status(404).json({
                message: "Purchase request not found."
            });
        }

        const isBuyer = request.buyer.equals(req.user._id);
        const isSeller = request.seller.equals(req.user._id);

        if (!isBuyer && !isSeller) {
            return res.status(403).json({
                message: "You are not authorized to update this request."
            });
        }

        const item = await Item.findById(request.item);

        if (!item) {
            return res.status(404).json({
                message: "Item not found."
            });
        }

        // Seller can accept or reject a pending request.
        if (isSeller && ["Accepted", "Rejected"].includes(status)) {
            if (request.status !== "Pending") {
                return res.status(400).json({
                    message: "Only pending requests can be accepted or rejected."
                });
            }

            if (status === "Accepted") {
                if (item.status !== "Available") {
                    return res.status(400).json({
                        message: "This item is no longer available."
                    });
                }

                item.status = "Reserved";
                await item.save();
            }

            request.status = status;
        }

        // Buyer can cancel a pending or accepted request.
        else if (isBuyer && status === "Cancelled") {
            if (!["Pending", "Accepted"].includes(request.status)) {
                return res.status(400).json({
                    message: "This request cannot be cancelled."
                });
            }

            if (request.status === "Accepted" && item.status === "Reserved") {
                item.status = "Available";
                await item.save();
            }

            request.status = "Cancelled";
        }

        // Seller can mark an accepted request as completed.
        else if (isSeller && status === "Completed") {
            if (request.status !== "Accepted") {
                return res.status(400).json({
                    message: "Only accepted requests can be completed."
                });
            }

            item.status = "Sold";
            await item.save();

            request.status = "Completed";
        }

        else {
            return res.status(403).json({
                message: "You are not allowed to perform this action."
            });
        }

        await request.save();

        res.status(200).json({
            message: "Purchase request status updated successfully.",
            request
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to update purchase request.",
            error: error.message
        });
    }
});

module.exports = router;