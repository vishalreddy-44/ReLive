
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

        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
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
        }
    },
    {
        timestamps: true
    }
);

const RepairRequest = mongoose.model(
    "RepairRequest",
    repairRequestSchema
);

module.exports = RepairRequest;
