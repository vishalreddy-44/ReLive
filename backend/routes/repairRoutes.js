
const express = require("express");
const mongoose = require("mongoose");

const RepairRequest = require("../models/RepairRequest");
const Notification = require("../models/Notification");
const { protect } = require("../middleware/authMiddleware");
const upload = require("../middleware/upload");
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
            type: "repair",
            title,
            message,
            relatedId,
            relatedModel: "RepairRequest"
        });

        if (io) {
            io.to(`user:${recipient}`).emit(
                "new_notification",
                notification
            );
        }
    } catch (error) {
        console.error("Repair notification error:", error.message);
    }
}

/* =========================
   GET MY REPAIR REQUESTS
========================= */

router.get("/my", protect, async function (req, res) {
    try {
        const requests = await RepairRequest.find({
            $or: [
                { user: req.user._id },
                { provider: req.user._id }
            ]
        })
            .populate("user", "name email")
            .populate("provider", "name email isOnline")
            .sort({ createdAt: -1 });

        res.status(200).json({
            message: "Repair requests fetched successfully.",
            requests
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch repair requests.",
            error: error.message
        });
    }
});


/* =========================
   GET AVAILABLE REPAIR REQUESTS
   FOR REPAIR PROVIDERS
========================= */

router.get("/provider/incoming", protect, async function (req, res) {
    try {
        if (req.user.role !== "repair_provider" &&
            req.user.role !== "admin") {
            return res.status(403).json({
                message: "Only repair providers can view incoming requests."
            });
        }

        const requests = await RepairRequest.find({
            status: "Pending",
            provider: null
        })
            .populate("user", "name email")
            .sort({ createdAt: -1 });

        res.status(200).json({
            message: "Available repair requests fetched successfully.",
            requests
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch incoming repair requests.",
            error: error.message
        });
    }
});


/* =========================
   SUBMIT REPAIR REQUEST
========================= */

router.post("/", protect, upload.single("image"), async function (req, res) {
    try {
        const {
            itemName,
            category,
            description,
            location
        } = req.body;

        if (
            !itemName ||
            !category ||
            !description ||
            !location
        ) {
            return res.status(400).json({
                message: "Please provide all required repair request details."
            });
        }

       const newRequest = new RepairRequest({
    itemName: itemName.trim(),
    category,
    description: description.trim(),
    location: location.trim(),
    image: req.file ? `/uploads/${req.file.filename}` : "",
    user: req.user._id
});
        const savedRequest = await newRequest.save();

        res.status(201).json({
            message: "Repair request submitted successfully.",
            request: savedRequest
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to submit repair request.",
            error: error.message
        });
    }
});


/* =========================
   UPDATE REPAIR REQUEST STATUS
========================= */

router.patch("/:id/status", protect, async function (req, res) {
    try {
        const requestId = req.params.id;
        const {
            status,
            estimatedCost,
            scheduledDate,
            providerMessage
        } = req.body;

        if (!mongoose.Types.ObjectId.isValid(requestId)) {
            return res.status(400).json({
                message: "Invalid repair request ID."
            });
        }

        const allowedStatuses = [
            "Accepted",
            "Rejected",
            "In Progress",
            "Completed",
            "Cancelled"
        ];

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                message: "Invalid repair request status."
            });
        }

        const request = await RepairRequest.findById(requestId);

        if (!request) {
            return res.status(404).json({
                message: "Repair request not found."
            });
        }

        const isOwner = request.user.equals(req.user._id);

        const isProvider =
            req.user.role === "repair_provider" ||
            req.user.role === "admin";

        const io = req.app.get("io");

        let notificationRecipient = null;
        let notificationTitle = "";
        let notificationMessage = "";

        /* =========================
           PROVIDER ACCEPTS REQUEST
        ========================= */

        if (isProvider && status === "Accepted") {
            if (request.status !== "Pending" || request.provider) {
                return res.status(400).json({
                    message: "This repair request is no longer available."
                });
            }

            if (estimatedCost !== undefined) {
                const cost = Number(estimatedCost);

                if (!Number.isFinite(cost) || cost < 0) {
                    return res.status(400).json({
                        message: "Estimated cost must be a valid non-negative amount."
                    });
                }

                request.estimatedCost = cost;
            }

            if (scheduledDate !== undefined) {
                const date = new Date(scheduledDate);

                if (Number.isNaN(date.getTime())) {
                    return res.status(400).json({
                        message: "Please provide a valid scheduled date."
                    });
                }

                request.scheduledDate = date;
            }

            if (providerMessage !== undefined) {
                request.providerMessage =
                    String(providerMessage).trim().slice(0, 1000);
            }

            request.status = "Accepted";
            request.provider = req.user._id;
            request.acceptedAt = new Date();

            notificationRecipient = request.user;
            notificationTitle = "Repair Request Accepted";
            notificationMessage =
                "A repair provider has accepted your repair request.";
        }

        /* =========================
           PROVIDER REJECTS REQUEST
        ========================= */

        else if (isProvider && status === "Rejected") {
            if (request.status !== "Pending" || request.provider) {
                return res.status(400).json({
                    message: "This repair request is no longer available."
                });
            }

            request.status = "Rejected";
            request.provider = req.user._id;
            request.rejectedAt = new Date();

            if (providerMessage !== undefined) {
                request.providerMessage =
                    String(providerMessage).trim().slice(0, 1000);
            }

            notificationRecipient = request.user;
            notificationTitle = "Repair Request Rejected";
            notificationMessage =
                "Your repair request was rejected by a repair provider.";
        }

        /* =========================
           PROVIDER STARTS REPAIR
        ========================= */

        else if (isProvider && status === "In Progress") {
            if (
                request.status !== "Accepted" ||
                !request.provider ||
                !request.provider.equals(req.user._id)
            ) {
                return res.status(400).json({
                    message: "You can only start repairs assigned to you."
                });
            }

            request.status = "In Progress";
            request.startedAt = new Date();

            notificationRecipient = request.user;
            notificationTitle = "Repair Started";
            notificationMessage =
                "The repair provider has started working on your item.";
        }

        /* =========================
           PROVIDER COMPLETES REPAIR
        ========================= */

        else if (isProvider && status === "Completed") {
            if (
                request.status !== "In Progress" ||
                !request.provider ||
                !request.provider.equals(req.user._id)
            ) {
                return res.status(400).json({
                    message: "Only repairs assigned to you and in progress can be completed."
                });
            }

            request.status = "Completed";
            request.completedAt = new Date();

            notificationRecipient = request.user;
            notificationTitle = "Repair Completed";
            notificationMessage =
                "Your repair provider has marked the repair as completed.";
        }

        /* =========================
           USER CANCELS REQUEST
        ========================= */

        else if (isOwner && status === "Cancelled") {
            if (!["Pending", "Accepted"].includes(request.status)) {
                return res.status(400).json({
                    message: "This repair request cannot be cancelled."
                });
            }

            request.status = "Cancelled";

            notificationRecipient = request.provider;
            notificationTitle = "Repair Request Cancelled";
            notificationMessage =
                "The customer has cancelled the repair request.";
        }

        else {
            return res.status(403).json({
                message: "You are not authorized to perform this action."
            });
        }

        await request.save();

        if (notificationRecipient) {
            await sendNotification(io, {
                recipient: notificationRecipient,
                sender: req.user._id,
                title: notificationTitle,
                message: notificationMessage,
                relatedId: request._id
            });
        }

        const updatedRequest = await RepairRequest.findById(request._id)
            .populate("user", "name email")
            .populate("provider", "name email isOnline");

        res.status(200).json({
            message: "Repair request updated successfully.",
            request: updatedRequest
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to update repair request.",
            error: error.message
        });
    }
});

module.exports = router;
