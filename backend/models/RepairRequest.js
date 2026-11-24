
const mongoose = require("mongoose");

const repairRequestSchema = new mongoose.Schema(
    {
        itemName: {
            type: String,
            required: true,
            trim: true
        },

        category: {
            type: String,
            required: true,
            trim: true
        },

        description: {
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

        // Assigned repair provider
        provider: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        // Repair service details
        estimatedCost: {
            type: Number,
            min: 0,
            default: null
        },

        scheduledDate: {
            type: Date,
            default: null
        },

        providerMessage: {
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
                "In Progress",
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

        startedAt: {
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
repairRequestSchema.index({
    user: 1,
    createdAt: -1
});

repairRequestSchema.index({
    provider: 1,
    status: 1
});

const RepairRequest = mongoose.model(
    "RepairRequest",
    repairRequestSchema
);

module.exports = RepairRequest;
