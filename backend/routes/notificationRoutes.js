
const express = require("express");
const mongoose = require("mongoose");

const Notification = require("../models/Notification");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

/* =========================
   GET ALL MY NOTIFICATIONS
========================= */

router.get("/", protect, async function (req, res) {
    try {
        const page = Math.max(1, Number(req.query.page) || 1);
        const limit = Math.min(
            100,
            Math.max(1, Number(req.query.limit) || 50)
        );

        const skip = (page - 1) * limit;

        const notifications = await Notification.find({
            recipient: req.user._id
        })
            .populate("sender", "name role isOnline")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit);

        const total = await Notification.countDocuments({
            recipient: req.user._id
        });

        const unreadCount = await Notification.countDocuments({
            recipient: req.user._id,
            isRead: false
        });

        res.status(200).json({
            message: "Notifications fetched successfully.",
            notifications,
            pagination: {
                currentPage: page,
                totalPages: Math.ceil(total / limit),
                totalNotifications: total,
                limit
            },
            unreadCount
        });

    } catch (error) {
        console.error("Fetch notifications error:", error);

        res.status(500).json({
            message: "Failed to fetch notifications."
        });
    }
});


/* =========================
   GET UNREAD NOTIFICATION COUNT
========================= */

router.get("/unread-count", protect, async function (req, res) {
    try {
        const count = await Notification.countDocuments({
            recipient: req.user._id,
            isRead: false
        });

        res.status(200).json({
            unreadCount: count
        });

    } catch (error) {
        console.error("Unread count error:", error);

        res.status(500).json({
            message: "Failed to fetch unread notification count."
        });
    }
});


/* =========================
   MARK ONE NOTIFICATION AS READ
========================= */

router.patch("/:id/read", protect, async function (req, res) {
    try {
        const notificationId = req.params.id;

        if (!mongoose.Types.ObjectId.isValid(notificationId)) {
            return res.status(400).json({
                message: "Invalid notification ID."
            });
        }

        const notification = await Notification.findOneAndUpdate(
            {
                _id: notificationId,
                recipient: req.user._id
            },
            {
                $set: {
                    isRead: true,
                    readAt: new Date()
                }
            },
            {
                new: true
            }
        ).populate("sender", "name role");

        if (!notification) {
            return res.status(404).json({
                message: "Notification not found."
            });
        }

        const unreadCount = await Notification.countDocuments({
            recipient: req.user._id,
            isRead: false
        });

        const io = req.app.get("io");

        if (io) {
            io.to(`user:${req.user._id.toString()}`).emit(
                "notification_count_updated",
                { unreadCount }
            );
        }

        res.status(200).json({
            message: "Notification marked as read.",
            notification,
            unreadCount
        });

    } catch (error) {
        console.error("Mark notification read error:", error);

        res.status(500).json({
            message: "Failed to mark notification as read."
        });
    }
});


/* =========================
   MARK ALL NOTIFICATIONS AS READ
========================= */

router.patch("/read-all", protect, async function (req, res) {
    try {
        const readAt = new Date();

        const result = await Notification.updateMany(
            {
                recipient: req.user._id,
                isRead: false
            },
            {
                $set: {
                    isRead: true,
                    readAt
                }
            }
        );

        const io = req.app.get("io");

        if (io) {
            io.to(`user:${req.user._id.toString()}`).emit(
                "notification_count_updated",
                { unreadCount: 0 }
            );
        }

        res.status(200).json({
            message: "All notifications marked as read.",
            modifiedCount: result.modifiedCount,
            unreadCount: 0
        });

    } catch (error) {
        console.error("Mark all notifications read error:", error);

        res.status(500).json({
            message: "Failed to mark notifications as read."
        });
    }
});


/* =========================
   DELETE ONE NOTIFICATION
========================= */

router.delete("/:id", protect, async function (req, res) {
    try {
        const notificationId = req.params.id;

        if (!mongoose.Types.ObjectId.isValid(notificationId)) {
            return res.status(400).json({
                message: "Invalid notification ID."
            });
        }

        const notification = await Notification.findOneAndDelete({
            _id: notificationId,
            recipient: req.user._id
        });

        if (!notification) {
            return res.status(404).json({
                message: "Notification not found."
            });
        }

        const unreadCount = await Notification.countDocuments({
            recipient: req.user._id,
            isRead: false
        });

        const io = req.app.get("io");

        if (io) {
            io.to(`user:${req.user._id.toString()}`).emit(
                "notification_count_updated",
                { unreadCount }
            );
        }

        res.status(200).json({
            message: "Notification deleted successfully.",
            unreadCount
        });

    } catch (error) {
        console.error("Delete notification error:", error);

        res.status(500).json({
            message: "Failed to delete notification."
        });
    }
});


module.exports = router;
