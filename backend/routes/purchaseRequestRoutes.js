
const express = require("express");
const mongoose = require("mongoose");

const PurchaseRequest = require("../models/PurchaseRequest");
const Item = require("../models/Item");
const Notification = require("../models/Notification");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

/* =========================
   NOTIFICATION HELPER
========================= */

async function sendNotification(io, {
    recipient,
    sender,
    title,
    message,
    relatedId
}) {
    try {
        const notification = await Notification.create({
            recipient,
            sender,
            type: "purchase",
            title,
            message,
            relatedId,
            relatedModel: "PurchaseRequest"
        });

        if (io) {
            io.to(`user:${recipient}`).emit(
                "new_notification",
                notification
            );
        }
    } catch (error) {
        console.error("Purchase notification error:", error.message);
    }
}

/* =========================
   CREATE PURCHASE REQUEST
========================= */

router.post("/", protect, async function (req, res) {
    try {
        const { itemId, message } = req.body;

        if (!itemId || !mongoose.Types.ObjectId.isValid(itemId)) {
            return res.status(400).json({
                message: "A valid item ID is required."
            });
        }

        if (message !== undefined && typeof message !== "string") {
            return res.status(400).json({
                message: "Message must be valid text."
            });
        }

        const item = await Item.findById(itemId);

        if (!item || item.isDeleted) {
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

        const purchaseRequest = await PurchaseRequest.create({
            item: item._id,
            buyer: req.user._id,
            seller: item.user,
            message: message ? message.trim().slice(0, 1000) : "",
            itemSnapshot: {
                name: item.name,
                category: item.category,
                description: item.description,
                price: item.price,
                location: item.location
            }
        });

        await sendNotification(req.app.get("io"), {
            recipient: item.user,
            sender: req.user._id,
            title: "New Purchase Request",
            message: `Someone is interested in purchasing your item: ${item.name}.`,
            relatedId: purchaseRequest._id
        });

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
            .populate("buyer", "name email role")
            .populate("seller", "name email role")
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
        const requestId = req.params.id;

        if (!mongoose.Types.ObjectId.isValid(requestId)) {
            return res.status(400).json({
                message: "Invalid purchase request ID."
            });
        }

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

        const request = await PurchaseRequest.findById(requestId);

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
                message: "The item associated with this request no longer exists."
            });
        }

        let notificationTitle = "";
        let notificationMessage = "";
        let notificationRecipient = null;

        /* SELLER ACCEPTS REQUEST */

        if (isSeller && status === "Accepted") {
            if (request.status !== "Pending") {
                return res.status(400).json({
                    message: "Only pending requests can be accepted."
                });
            }

            // Atomically reserve the item.
            const reservedItem = await Item.findOneAndUpdate(
                {
                    _id: item._id,
                    status: "Available",
                    isDeleted: false
                },
                {
                    $set: { status: "Reserved" }
                },
                { new: true }
            );

            if (!reservedItem) {
                return res.status(400).json({
                    message: "This item is no longer available."
                });
            }

            request.status = "Accepted";
            request.acceptedAt = new Date();

            notificationTitle = "Purchase Request Accepted";
            notificationMessage = "Your purchase request has been accepted.";
            notificationRecipient = request.buyer;
        }

        /* SELLER REJECTS REQUEST */

        else if (isSeller && status === "Rejected") {
            if (request.status !== "Pending") {
                return res.status(400).json({
                    message: "Only pending requests can be rejected."
                });
            }

            request.status = "Rejected";
            request.rejectedAt = new Date();

            notificationTitle = "Purchase Request Rejected";
            notificationMessage = "Your purchase request was rejected by the seller.";
            notificationRecipient = request.buyer;
        }

        /* BUYER CANCELS REQUEST */

        else if (isBuyer && status === "Cancelled") {
            if (!["Pending", "Accepted"].includes(request.status)) {
                return res.status(400).json({
                    message: "This request cannot be cancelled."
                });
            }

            if (request.status === "Accepted") {
                await Item.findOneAndUpdate(
                    {
                        _id: item._id,
                        status: "Reserved"
                    },
                    {
                        $set: { status: "Available" }
                    }
                );
            }

            request.status = "Cancelled";
            request.cancelledAt = new Date();

            notificationTitle = "Purchase Request Cancelled";
            notificationMessage = "The buyer has cancelled the purchase request.";
            notificationRecipient = request.seller;
        }

        /* SELLER COMPLETES PURCHASE */

        else if (isSeller && status === "Completed") {
            if (request.status !== "Accepted") {
                return res.status(400).json({
                    message: "Only accepted requests can be completed."
                });
            }

            const soldItem = await Item.findOneAndUpdate(
                {
                    _id: item._id,
                    status: "Reserved"
                },
                {
                    $set: { status: "Sold" }
                },
                { new: true }
            );

            if (!soldItem) {
                return res.status(400).json({
                    message: "The item is no longer reserved. Please check its current status."
                });
            }

            request.status = "Completed";
            request.completedAt = new Date();

            notificationTitle = "Purchase Completed";
            notificationMessage = "The seller has marked your purchase as completed.";
            notificationRecipient = request.buyer;
        }

        else {
            return res.status(403).json({
                message: "You are not allowed to perform this action."
            });
        }

        await request.save();

        if (notificationRecipient) {
            await sendNotification(req.app.get("io"), {
                recipient: notificationRecipient,
                sender: req.user._id,
                title: notificationTitle,
                message: notificationMessage,
                relatedId: request._id
            });
        }

        const updatedRequest = await PurchaseRequest.findById(request._id)
            .populate("item")
            .populate("buyer", "name email")
            .populate("seller", "name email");

        res.status(200).json({
            message: "Purchase request status updated successfully.",
            request: updatedRequest
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to update purchase request.",
            error: error.message
        });
    }
});

module.exports = router;
