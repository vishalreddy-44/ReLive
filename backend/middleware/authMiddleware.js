
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");

/* =========================
   VERIFY JWT TOKEN
========================= */

async function protect(req, res, next) {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                message: "Access denied. Please login first."
            });
        }

        const token = authHeader.substring(7).trim();

        if (!token) {
            return res.status(401).json({
                message: "Authentication token is missing."
            });
        }

        if (!process.env.JWT_SECRET) {
            console.error("JWT_SECRET is missing from environment variables.");

            return res.status(500).json({
                message: "Authentication service is not configured."
            });
        }

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        if (
            !decoded.userId ||
            !mongoose.Types.ObjectId.isValid(decoded.userId)
        ) {
            return res.status(401).json({
                message: "Invalid authentication token."
            });
        }

        // Fetch the latest user details and role from the database.
        const user = await User.findById(decoded.userId)
            .select("-password");

        if (!user) {
            return res.status(401).json({
                message: "User no longer exists. Please register again."
            });
        }

        // Always use the database role rather than trusting
        // the role stored inside the JWT token.
        req.user = user;

        next();

    } catch (error) {
        if (error.name === "TokenExpiredError") {
            return res.status(401).json({
                message: "Your session has expired. Please login again."
            });
        }

        if (error.name === "JsonWebTokenError") {
            return res.status(401).json({
                message: "Invalid authentication token."
            });
        }

        console.error("Authentication error:", error);

        return res.status(500).json({
            message: "Authentication failed."
        });
    }
}


/* =========================
   CHECK USER ROLE
========================= */

function authorizeRoles(...roles) {
    return function (req, res, next) {

        if (!req.user) {
            return res.status(401).json({
                message: "Please login to access this resource."
            });
        }

        if (!roles.includes(req.user.role)) {
            return res.status(403).json({
                message: "You are not authorized to access this resource."
            });
        }

        next();
    };
}


/* =========================
   EXPORT MIDDLEWARE
========================= */

module.exports = {
    protect,
    authorizeRoles
};
