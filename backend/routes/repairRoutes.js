
const express = require("express");
const RepairRequest = require("../models/RepairRequest");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

/* GET MY REPAIR REQUESTS */

router.get("/my", protect, async function (req, res) {
    try {
        const requests = await RepairRequest.find({
            user: req.user._id
        }).sort({ createdAt: -1 });

        res.status(200).json({
            message: "Your repair requests fetched successfully",
            requests: requests
        });
    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch your repair requests",
            error: error.message
        });
    }
});

/* SUBMIT REPAIR REQUEST */

router.post("/", protect, async function (req, res) {
    try {
        const newRequest = new RepairRequest({
            itemName: req.body.itemName,
            category: req.body.category,
            description: req.body.description,
            location: req.body.location,
            user: req.user._id
        });

        const savedRequest = await newRequest.save();

        res.status(201).json({
            message: "Repair request submitted successfully",
            request: savedRequest
        });
    } catch (error) {
        res.status(500).json({
            message: "Failed to submit repair request",
            error: error.message
        });
    }
});

/* UPDATE REPAIR REQUEST STATUS */

router.patch("/:id/status", protect, async function (req, res) {
    try {
        const allowedTransitions = {
            "Pending": ["Accepted", "Rejected"],
            "Accepted": ["In Progress"],
            "Rejected": [],
            "In Progress": ["Completed"],
            "Completed": []
        };

        const newStatus = req.body.status;

        const request = await RepairRequest.findOne({
            _id: req.params.id,
            user: req.user._id
        });

        if (!request) {
            return res.status(404).json({
                message: "Repair request not found or access denied."
            });
        }

        if (!allowedTransitions[request.status].includes(newStatus)) {
            return res.status(400).json({
                message: "Invalid status transition."
            });
        }

        request.status = newStatus;
        await request.save();

        res.status(200).json({
            message: "Repair request status updated successfully",
            request: request
        });
    } catch (error) {
        res.status(500).json({
            message: "Failed to update repair request status",
            error: error.message
        });
    }
});

module.exports = router;
