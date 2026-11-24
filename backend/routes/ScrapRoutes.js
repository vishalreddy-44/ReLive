
const express = require("express");
const mongoose = require("mongoose");

const ScrapRequest = require("../models/ScrapRequest");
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
            type: "scrap",
            title,
            message,
            relatedId,
            relatedModel: "ScrapRequest"
        });

        if (io) {
            io.to(`user:${recipient}`).emit(
                "new_notification",
                notification
            );
        }
    } catch (error) {
        console.error("Scrap notification error:", error.message);
    }
}

/* =========================
   GET MY SCRAP REQUESTS
========================= */

router.get("/my", protect, async function (req, res) {
    try {
        const requests = await ScrapRequest.find({
            $or: [
                { user: req.user._id },
                { collector: req.user._id }
            ]
        })
            .populate("user", "name email")
            .populate("collector", "name email isOnline")
            .sort({ createdAt: -1 });

        res.status(200).json({
            message: "Scrap requests fetched successfully.",
            requests
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch scrap requests.",
            error: error.message
        });
    }
});


/* =========================
   GET INCOMING SCRAP REQUESTS
   FOR SCRAP COLLECTORS
========================= */

router.get("/collector/incoming", protect, async function (req, res) {
    try {
        if (
            req.user.role !== "scrap_collector" &&
            req.user.role !== "admin"
        ) {
            return res.status(403).json({
                message: "Only scrap collectors can view incoming requests."
            });
        }

        const requests = await ScrapRequest.find({
            status: "Pending",
            collector: null
        })
            .populate("user", "name email")
            .sort({ createdAt: -1 });

        res.status(200).json({
            message: "Available scrap requests fetched successfully.",
            requests
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch incoming scrap requests.",
            error: error.message
        });
    }
});


/* =========================
   SUBMIT SCRAP REQUEST
========================= */

router.post("/", protect, upload.single("image"), async function (req, res) {
    try {
        const {
            category,
            quantity,
            unit,
            location
        } = req.body;

        if (!category || !quantity || !unit || !location) {
            return res.status(400).json({
                message: "Please provide all required scrap request details."
            });
        }

        const quantityValue = Number(quantity);

        if (!Number.isFinite(quantityValue) || quantityValue <= 0) {
            return res.status(400).json({
                message: "Quantity must be a valid positive number."
            });
        }
const newRequest = new ScrapRequest({
    category,
    quantity: quantityValue,
    unit,
    location: String(location).trim(),
    image: req.file ? `/uploads/${req.file.filename}` : "",
    user: req.user._id
});
        const savedRequest = await newRequest.save();

        res.status(201).json({
            message: "Scrap pickup request submitted successfully.",
            request: savedRequest
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to submit scrap pickup request.",
            error: error.message
        });
    }
});


/* =========================
   UPDATE SCRAP REQUEST STATUS
========================= */

router.patch("/:id/status", protect, async function (req, res) {
    try {
        const requestId = req.params.id;

        const {
            status,
            scheduledPickupAt,
            estimatedAmount,
            actualQuantity,
            collectorMessage
        } = req.body;

        if (!mongoose.Types.ObjectId.isValid(requestId)) {
            return res.status(400).json({
                message: "Invalid scrap request ID."
            });
        }

        const allowedStatuses = [
            "Accepted",
            "Rejected",
            "Pickup Scheduled",
            "Picked Up",
            "Completed",
            "Cancelled"
        ];

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                message: "Invalid scrap request status."
            });
        }

        let request = await ScrapRequest.findById(requestId);

        if (!request) {
            return res.status(404).json({
                message: "Scrap request not found."
            });
        }

        const isOwner = request.user.equals(req.user._id);

        const isCollector =
            req.user.role === "scrap_collector" ||
            req.user.role === "admin";

        const io = req.app.get("io");

        let notificationRecipient = null;
        let notificationTitle = "";
        let notificationMessage = "";

        /* =========================
           COLLECTOR ACCEPTS REQUEST
        ========================= */

        if (isCollector && status === "Accepted") {
            if (request.status !== "Pending" || request.collector) {
                return res.status(400).json({
                    message: "This scrap request is no longer available."
                });
            }

            // Atomically assign the request to one collector.
            request = await ScrapRequest.findOneAndUpdate(
                {
                    _id: requestId,
                    status: "Pending",
                    collector: null
                },
                {
                    $set: {
                        collector: req.user._id,
                        status: "Accepted",
                        acceptedAt: new Date()
                    }
                },
                { new: true }
            );

            if (!request) {
                return res.status(400).json({
                    message: "Another collector has already accepted this request."
                });
            }

            notificationRecipient = request.user;
            notificationTitle = "Scrap Request Accepted";
            notificationMessage =
                "A scrap collector has accepted your pickup request.";
        }

        /* =========================
           COLLECTOR REJECTS REQUEST
        ========================= */

        else if (isCollector && status === "Rejected") {
            if (request.status !== "Pending" || request.collector) {
                return res.status(400).json({
                    message: "This scrap request is no longer available."
                });
            }

            request.status = "Rejected";
            request.rejectedAt = new Date();

            if (collectorMessage !== undefined) {
                request.collectorMessage =
                    String(collectorMessage).trim().slice(0, 1000);
            }

            notificationRecipient = request.user;
            notificationTitle = "Scrap Request Rejected";
            notificationMessage =
                "Your scrap pickup request was rejected.";
        }

        /* =========================
           COLLECTOR SCHEDULES PICKUP
        ========================= */

        else if (isCollector && status === "Pickup Scheduled") {
            if (
                request.status !== "Accepted" ||
                !request.collector ||
                !request.collector.equals(req.user._id)
            ) {
                return res.status(400).json({
                    message: "You can only schedule pickups for requests assigned to you."
                });
            }

            if (!scheduledPickupAt) {
                return res.status(400).json({
                    message: "Please provide a pickup date and time."
                });
            }

            const pickupDate = new Date(scheduledPickupAt);

            if (Number.isNaN(pickupDate.getTime())) {
                return res.status(400).json({
                    message: "Please provide a valid pickup date."
                });
            }

            if (pickupDate < new Date()) {
                return res.status(400).json({
                    message: "Pickup date cannot be in the past."
                });
            }

            request.scheduledPickupAt = pickupDate;

            if (estimatedAmount !== undefined) {
                const amount = Number(estimatedAmount);

                if (!Number.isFinite(amount) || amount < 0) {
                    return res.status(400).json({
                        message: "Estimated amount must be a valid non-negative number."
                    });
                }

                request.estimatedAmount = amount;
            }

            if (collectorMessage !== undefined) {
                request.collectorMessage =
                    String(collectorMessage).trim().slice(0, 1000);
            }

            request.status = "Pickup Scheduled";

            notificationRecipient = request.user;
            notificationTitle = "Scrap Pickup Scheduled";
            notificationMessage =
                `Your scrap pickup has been scheduled for ${pickupDate.toLocaleString()}.`;
        }

        /* =========================
           COLLECTOR MARKS PICKED UP
        ========================= */

        else if (isCollector && status === "Picked Up") {
            if (
                request.status !== "Pickup Scheduled" ||
                !request.collector ||
                !request.collector.equals(req.user._id)
            ) {
                return res.status(400).json({
                    message: "Only scheduled pickups assigned to you can be marked as picked up."
                });
            }

            if (actualQuantity !== undefined) {
                const quantity = Number(actualQuantity);

                if (!Number.isFinite(quantity) || quantity <= 0) {
                    return res.status(400).json({
                        message: "Actual quantity must be a valid positive number."
                    });
                }

                request.actualQuantity = quantity;
            }

            request.status = "Picked Up";
            request.pickedUpAt = new Date();

            notificationRecipient = request.user;
            notificationTitle = "Scrap Picked Up";
            notificationMessage =
                "The collector has picked up your scrap.";
        }

        /* =========================
           COLLECTOR COMPLETES REQUEST
        ========================= */

        else if (isCollector && status === "Completed") {
            if (
                request.status !== "Picked Up" ||
                !request.collector ||
                !request.collector.equals(req.user._id)
            ) {
                return res.status(400).json({
                    message: "Only pickups assigned to you and marked as picked up can be completed."
                });
            }

            request.status = "Completed";
            request.completedAt = new Date();

            notificationRecipient = request.user;
            notificationTitle = "Scrap Request Completed";
            notificationMessage =
                "Your scrap pickup request has been completed.";
        }

        /* =========================
           CUSTOMER CANCELS REQUEST
        ========================= */

        else if (isOwner && status === "Cancelled") {
            if (!["Pending", "Accepted"].includes(request.status)) {
                return res.status(400).json({
                    message: "This scrap request cannot be cancelled."
                });
            }

            request.status = "Cancelled";

            notificationRecipient = request.collector;
            notificationTitle = "Scrap Request Cancelled";
            notificationMessage =
                "The customer has cancelled the scrap pickup request.";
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

        const updatedRequest = await ScrapRequest.findById(request._id)
            .populate("user", "name email")
            .populate("collector", "name email isOnline");

        res.status(200).json({
            message: "Scrap request updated successfully.",
            request: updatedRequest
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to update scrap request.",
            error: error.message
        });
    }
});

module.exports = router;
