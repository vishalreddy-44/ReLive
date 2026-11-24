
const mongoose = require("mongoose");

const purchaseRequestSchema = new mongoose.Schema(
    {
        item: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Item",
            required: true
        },

        // Preserve item details for transaction history
        itemSnapshot: {
            name: {
                type: String,
                default: ""
            },
            category: {
                type: String,
                default: ""
            },
            description: {
                type: String,
                default: ""
            },
            price: {
                type: Number,
                default: 0
            },
            location: {
                type: String,
                default: ""
            }
        },

        buyer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        seller: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        message: {
            type: String,
            trim: true,
            maxlength: 500,
            default: ""
        },

        status: {
            type: String,
            enum: [
                "Pending",
                "Accepted",
                "Rejected",
                "Cancelled",
                "Completed"
            ],
            default: "Pending"
        },

        acceptedAt: {
            type: Date,
            default: null
        },

        rejectedAt: {
            type: Date,
            default: null
        },

        cancelledAt: {
            type: Date,
            default: null
        },

        completedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

// Efficient buyer and seller purchase history
purchaseRequestSchema.index({
    buyer: 1,
    createdAt: -1
});

purchaseRequestSchema.index({
    seller: 1,
    createdAt: -1
});

module.exports = mongoose.model(
    "PurchaseRequest",
    purchaseRequestSchema
);
