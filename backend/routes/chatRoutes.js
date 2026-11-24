
const express = require("express");
const mongoose = require("mongoose");

const Chat = require("../models/Chat");
const Message = require("../models/Message");
const Item = require("../models/Item");
const RepairRequest = require("../models/RepairRequest");
const ScrapRequest = require("../models/ScrapRequest");
const Notification = require("../models/Notification");

const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

/* =========================
   NOTIFICATION HELPER
========================= */

async function sendChatNotification(io, {
    recipient,
    sender,
    title,
    message,
    chatId
}) {
    try {
        const notification = await Notification.create({
            recipient,
            sender,
            type: "chat",
            title,
            message,
            relatedId: chatId,
            relatedModel: "Chat"
        });

        if (io) {
            io.to(`user:${recipient.toString()}`).emit(
                "new_notification",
                notification
            );
        }
    } catch (error) {
        // Notification failure should not prevent message delivery.
        console.error("Chat notification error:", error.message);
    }
}


/* =========================
   GET ALL MY CONVERSATIONS
========================= */

router.get("/", protect, async function (req, res) {
    try {
        const chats = await Chat.find({
            participants: req.user._id,
            isActive: true
        })
            .populate(
                "participants",
                "name email role isOnline lastSeen"
            )
            .populate(
                "item",
                "name price status isDeleted"
            )
            .populate(
                "repairRequest",
                "itemName category status"
            )
            .populate(
                "scrapRequest",
                "category quantity unit status"
            )
            .sort({ lastMessageAt: -1 });

        res.status(200).json({
            message: "Conversations fetched successfully.",
            chats
        });

    } catch (error) {
        console.error("Fetch chats error:", error);

        res.status(500).json({
            message: "Failed to fetch conversations."
        });
    }
});


/* =========================
   CREATE OR GET CONVERSATION
========================= */

router.post("/", protect, async function (req, res) {
    try {
        const { contextType, relatedId } = req.body;

        if (
            !["item", "repair", "scrap"].includes(contextType) ||
            !relatedId ||
            !mongoose.Types.ObjectId.isValid(relatedId)
        ) {
            return res.status(400).json({
                message: "Invalid conversation details."
            });
        }

        let otherUser;
        let itemId = null;
        let repairRequestId = null;
        let scrapRequestId = null;

        /* ITEM CONVERSATION */

        if (contextType === "item") {
            const item = await Item.findById(relatedId);

            if (!item || item.isDeleted) {
                return res.status(404).json({
                    message: "Listing not found."
                });
            }

            if (item.status !== "Available") {
                return res.status(400).json({
                    message: "This listing is no longer available for new conversations."
                });
            }

            if (item.user.toString() === req.user._id.toString()) {
                return res.status(400).json({
                    message: "You cannot chat with yourself."
                });
            }

            otherUser = item.user;
            itemId = item._id;
        }

        /* REPAIR CONVERSATION */

        else if (contextType === "repair") {
            const request = await RepairRequest.findById(relatedId);

            if (
                !request ||
                !request.provider ||
                ![
                    request.user.toString(),
                    request.provider.toString()
                ].includes(req.user._id.toString())
            ) {
                return res.status(403).json({
                    message: "You are not authorized to access this repair conversation."
                });
            }

            otherUser =
                request.user.toString() === req.user._id.toString()
                    ? request.provider
                    : request.user;

            repairRequestId = request._id;
        }

        /* SCRAP CONVERSATION */

        else if (contextType === "scrap") {
            const request = await ScrapRequest.findById(relatedId);

            if (
                !request ||
                !request.collector ||
                ![
                    request.user.toString(),
                    request.collector.toString()
                ].includes(req.user._id.toString())
            ) {
                return res.status(403).json({
                    message: "You are not authorized to access this scrap conversation."
                });
            }

            otherUser =
                request.user.toString() === req.user._id.toString()
                    ? request.collector
                    : request.user;

            scrapRequestId = request._id;
        }

        const participants = [
            req.user._id,
            otherUser
        ];

        /* CHECK EXISTING CONVERSATION */

        const existingChat = await Chat.findOne({
            participants: {
                $all: participants,
                $size: 2
            },
            contextType,
            ...(itemId && { item: itemId }),
            ...(repairRequestId && {
                repairRequest: repairRequestId
            }),
            ...(scrapRequestId && {
                scrapRequest: scrapRequestId
            })
        });

        if (existingChat) {
            existingChat.isActive = true;
            await existingChat.save();

            const populatedChat = await Chat.findById(existingChat._id)
                .populate(
                    "participants",
                    "name email role isOnline lastSeen"
                )
                .populate("item", "name price status")
                .populate("repairRequest")
                .populate("scrapRequest");

            return res.status(200).json({
                message: "Conversation already exists.",
                chat: populatedChat
            });
        }

        /* CREATE NEW CONVERSATION */

        const chat = await Chat.create({
            participants,
            contextType,
            item: itemId,
            repairRequest: repairRequestId,
            scrapRequest: scrapRequestId
        });

        const populatedChat = await Chat.findById(chat._id)
            .populate(
                "participants",
                "name email role isOnline lastSeen"
            )
            .populate("item", "name price status")
            .populate("repairRequest")
            .populate("scrapRequest");

        const io = req.app.get("io");

        if (io) {
            io.to(`user:${otherUser.toString()}`).emit(
                "new_chat",
                populatedChat
            );
        }

        res.status(201).json({
            message: "Conversation created successfully.",
            chat: populatedChat
        });

    } catch (error) {
        console.error("Create chat error:", error);

        res.status(500).json({
            message: "Failed to create conversation."
        });
    }
});


/* =========================
   GET MESSAGES OF A CHAT
========================= */

router.get("/:chatId/messages", protect, async function (req, res) {
    try {
        const chatId = req.params.chatId;

        if (!mongoose.Types.ObjectId.isValid(chatId)) {
            return res.status(400).json({
                message: "Invalid conversation ID."
            });
        }

        const chat = await Chat.findOne({
            _id: chatId,
            participants: req.user._id
        });

        if (!chat) {
            return res.status(404).json({
                message: "Conversation not found or access denied."
            });
        }

        const messages = await Message.find({
            chat: chat._id
        })
            .populate("sender", "name role")
            .populate("receiver", "name role")
            .sort({ createdAt: 1 });

        res.status(200).json({
            message: "Messages fetched successfully.",
            messages
        });

    } catch (error) {
        console.error("Fetch messages error:", error);

        res.status(500).json({
            message: "Failed to fetch messages."
        });
    }
});


/* =========================
   SEND MESSAGE
========================= */

router.post("/:chatId/messages", protect, async function (req, res) {
    try {
        const chatId = req.params.chatId;

        if (!mongoose.Types.ObjectId.isValid(chatId)) {
            return res.status(400).json({
                message: "Invalid conversation ID."
            });
        }

        if (typeof req.body.text !== "string") {
            return res.status(400).json({
                message: "Please enter a valid message."
            });
        }

        const text = req.body.text.trim();

        if (!text || text.length > 2000) {
            return res.status(400).json({
                message: "Message must contain 1 to 2000 characters."
            });
        }

        const chat = await Chat.findOne({
            _id: chatId,
            participants: req.user._id,
            isActive: true
        });

        if (!chat) {
            return res.status(404).json({
                message: "Conversation not found or access denied."
            });
        }

        const receiver = chat.participants.find(
            participant =>
                participant.toString() !== req.user._id.toString()
        );

        if (!receiver) {
            return res.status(400).json({
                message: "Message recipient not found."
            });
        }

        /* SAVE MESSAGE */

        const message = await Message.create({
            chat: chat._id,
            sender: req.user._id,
            receiver,
            text
        });

        /* UPDATE CONVERSATION */

        chat.lastMessage = text;
        chat.lastMessageAt = new Date();

        await chat.save();

        const populatedMessage = await Message.findById(message._id)
            .populate("sender", "name role")
            .populate("receiver", "name role");

        const io = req.app.get("io");

        /* REAL-TIME MESSAGE DELIVERY */

        if (io) {
            io.to(`user:${receiver.toString()}`).emit(
                "new_message",
                {
                    chatId: chat._id,
                    message: populatedMessage
                }
            );

            // Update both participants' conversation lists.
            io.to(`user:${receiver.toString()}`).emit(
                "chat_updated",
                {
                    chatId: chat._id,
                    lastMessage: text,
                    lastMessageAt: chat.lastMessageAt
                }
            );

            io.to(`user:${req.user._id.toString()}`).emit(
                "chat_updated",
                {
                    chatId: chat._id,
                    lastMessage: text,
                    lastMessageAt: chat.lastMessageAt
                }
            );
        }

        /* SAVE NOTIFICATION */

        await sendChatNotification(io, {
            recipient: receiver,
            sender: req.user._id,
            title: "New Message",
            message: `${req.user.name}: ${text.substring(0, 100)}`,
            chatId: chat._id
        });

        res.status(201).json({
            message: "Message sent successfully.",
            data: populatedMessage
        });

    } catch (error) {
        console.error("Send message error:", error);

        res.status(500).json({
            message: "Failed to send message."
        });
    }
});


/* =========================
   MARK MESSAGES AS READ
========================= */

router.patch("/:chatId/read", protect, async function (req, res) {
    try {
        const chatId = req.params.chatId;

        if (!mongoose.Types.ObjectId.isValid(chatId)) {
            return res.status(400).json({
                message: "Invalid conversation ID."
            });
        }

        const chat = await Chat.findOne({
            _id: chatId,
            participants: req.user._id
        });

        if (!chat) {
            return res.status(404).json({
                message: "Conversation not found or access denied."
            });
        }

        const readAt = new Date();

        /* MARK UNREAD MESSAGES AS READ */

        await Message.updateMany(
            {
                chat: chat._id,
                receiver: req.user._id,
                isRead: false
            },
            {
                $set: {
                    isRead: true,
                    readAt
                }
            }
        );

        /* MARK CHAT NOTIFICATIONS AS READ */

        await Notification.updateMany(
            {
                recipient: req.user._id,
                type: "chat",
                relatedId: chat._id,
                isRead: false
            },
            {
                $set: {
                    isRead: true,
                    readAt
                }
            }
        );

        /* SEND READ RECEIPT */

        const otherUser = chat.participants.find(
            participant =>
                participant.toString() !== req.user._id.toString()
        );

        const io = req.app.get("io");

        if (io && otherUser) {
            io.to(`user:${otherUser.toString()}`).emit(
                "messages_read",
                {
                    chatId: chat._id,
                    readBy: req.user._id,
                    readAt
                }
            );
        }

        res.status(200).json({
            message: "Messages marked as read.",
            readAt
        });

    } catch (error) {
        console.error("Mark messages read error:", error);

        res.status(500).json({
            message: "Failed to mark messages as read."
        });
    }
});


module.exports = router;
