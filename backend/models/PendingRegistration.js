const mongoose = require("mongoose");

const pendingRegistrationSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true },
        email: { type: String, required: true, unique: true, lowercase: true, trim: true },
        password: { type: String, required: true },
        role: { type: String, required: true, enum: ["user", "repair_provider", "scrap_collector"] },
        otpHash: { type: String, required: true },
        attempts: { type: Number, default: 0 },
        expiresAt: { type: Date, required: true, index: { expires: 0 } }
    },
    { timestamps: true }
);

module.exports = mongoose.model("PendingRegistration", pendingRegistrationSchema);
