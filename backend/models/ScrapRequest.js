
const mongoose = require("mongoose");

const scrapRequestSchema = new mongoose.Schema(
    {
        category: {
            type: String,
            required: true,
            trim: true
        },

        quantity: {
            type: Number,
            required: true,
            min: 0
        },

        unit: {
            type: String,
            required: true,
            trim: true
        },

       location: {
    type: String,
    required: true,
    trim: true
},

image: {
    type: String,
    default: ""
},
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        // Assigned scrap collector
        collector: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        // Pickup and collection details
        scheduledPickupAt: {
            type: Date,
            default: null
        },

        estimatedAmount: {
            type: Number,
            min: 0,
            default: null
        },

        actualQuantity: {
            type: Number,
            min: 0,
            default: null
        },

        collectorMessage: {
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
                "Pickup Scheduled",
                "Picked Up",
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

        pickedUpAt: {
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

// Efficient request lookup
scrapRequestSchema.index({
    user: 1,
    createdAt: -1
});

scrapRequestSchema.index({
    collector: 1,
    status: 1
});

const ScrapRequest = mongoose.model(
    "ScrapRequest",
    scrapRequestSchema
);

module.exports = ScrapRequest;
