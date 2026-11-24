
const mongoose = require("mongoose");

const chatSchema = new mongoose.Schema(
    {
        participants: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
                required: true
            }
        ],

        // The listing or service related to this conversation
        contextType: {
            type: String,
            enum: ["item", "repair", "scrap", "general"],
            default: "item"
        },

        item: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Item",
            default: null
        },

        repairRequest: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "RepairRequest",
            default: null
        },

        scrapRequest: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "ScrapRequest",
            default: null
        },

        lastMessage: {
            type: String,
            default: ""
        },

        lastMessageAt: {
            type: Date,
            default: Date.now
        },

        isActive: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true
    }
);

chatSchema.index({
    participants: 1,
    lastMessageAt: -1
});

const Chat = mongoose.model("Chat", chatSchema);

module.exports = Chat;
