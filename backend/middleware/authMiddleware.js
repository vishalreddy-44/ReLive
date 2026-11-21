
const jwt = require("jsonwebtoken");
const User = require("../models/User");

// VERIFY JWT TOKEN
async function protect(req, res, next) {

    try {

        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                message: "Access denied. Please login first."
            });
        }

        const token = authHeader.split(" ")[1];

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        const user = await User.findById(decoded.userId).select("-password");

        if (!user) {
            return res.status(401).json({
                message: "User no longer exists."
            });
        }

        req.user = user;

        next();

    } catch (error) {

        return res.status(401).json({
            message: "Invalid or expired token."
        });

    }

}


// CHECK USER ROLE
function authorizeRoles(...roles) {

    return function (req, res, next) {

        if (!req.user || !roles.includes(req.user.role)) {

            return res.status(403).json({
                message: "You are not authorized to access this resource."
            });

        }

        next();

    };

}


module.exports = {
    protect,
    authorizeRoles
};
