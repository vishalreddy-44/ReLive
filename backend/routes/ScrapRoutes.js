
const express = require("express");
const ScrapRequest = require("../models/ScrapRequest");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

/* GET MY SCRAP REQUESTS */

router.get("/my", protect, async function (req, res) {
    try {
        const requests = await ScrapRequest.find({
            user: req.user._id
        }).sort({ createdAt: -1 });

        res.status(200).json({
            message: "Your scrap requests fetched successfully",
            requests: requests
        });
    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch your scrap requests",
            error: error.message
        });
    }
});

/* SUBMIT SCRAP REQUEST */

router.post("/", protect, async function (req, res) {
    try {
        const newRequest = new ScrapRequest({
            category: req.body.category,
            quantity: req.body.quantity,
            unit: req.body.unit,
            location: req.body.location,
            user: req.user._id
        });

        const savedRequest = await newRequest.save();

        res.status(201).json({
            message: "Scrap pickup request submitted successfully",
            request: savedRequest
        });
    } catch (error) {
        res.status(500).json({
            message: "Failed to submit scrap pickup request",
            error: error.message
        });
    }
});

/* UPDATE SCRAP REQUEST STATUS */

router.patch("/:id/status", protect, async function (req, res) {
    try {
        const allowedTransitions = {
            "Pending": ["Accepted", "Rejected"],
            "Accepted": ["Pickup Scheduled"],
            "Rejected": [],
            "Pickup Scheduled": ["Picked Up"],
            "Picked Up": ["Completed"],
            "Completed": []
        };

        const newStatus = req.body.status;

        const request = await ScrapRequest.findOne({
            _id: req.params.id,
            user: req.user._id
        });

        if (!request) {
            return res.status(404).json({
                message: "Scrap request not found or access denied."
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
            message: "Scrap request status updated successfully",
            request: request
        });
    } catch (error) {
        res.status(500).json({
            message: "Failed to update scrap request status",
            error: error.message
        });
    }
});

module.exports = router;
