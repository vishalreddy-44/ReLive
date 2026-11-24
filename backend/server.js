const path = require("path");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const dotenv = require("dotenv");
const http = require("http");
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");

dotenv.config();

const User = require("./models/User");

const itemRoutes = require("./routes/itemRoutes");
const repairRoutes = require("./routes/repairRoutes");
const scrapRoutes = require("./routes/scrapRoutes");
const authRoutes = require("./routes/authRoutes");
const purchaseRequestRoutes = require("./routes/purchaseRequestRoutes");
const chatRoutes = require("./routes/chatRoutes");
const notificationRoutes = require("./routes/notificationRoutes");

const app = express();
const server = http.createServer(app);

/* =========================
   EXPRESS CONFIGURATION
========================= */

app.use(cors({
    origin: true,
    credentials: true
}));

app.use(express.json({ limit: "10mb" }));

app.use(express.urlencoded({
    extended: true
}));
app.use(
    "/uploads",
    express.static(path.join(__dirname, "uploads"))
);
/* =========================
   SOCKET.IO CONFIGURATION
========================= */

const io = new Server(server, {
    cors: {
        origin: true,
        methods: ["GET", "POST", "PATCH", "DELETE"],
        credentials: true
    }
});

// Make Socket.IO accessible inside API routes.
app.set("io", io);

/* =========================
   SOCKET AUTHENTICATION
========================= */

io.use(async function (socket, next) {
    try {
        const token = socket.handshake.auth?.token;

        if (!token) {
            return next(
                new Error("Authentication required. Please login.")
            );
        }

        if (!process.env.JWT_SECRET) {
            return next(
                new Error("Authentication service is not configured.")
            );
        }

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        const user = await User.findById(
            decoded.userId
        ).select("-password");

        if (!user) {
            return next(
                new Error("User not found.")
            );
        }

        socket.user = user;

        next();

    } catch (error) {
        next(
            new Error("Invalid or expired authentication token.")
        );
    }
});


/* =========================
   HANDLE SOCKET CONNECTIONS
========================= */

io.on("connection", async function (socket) {
    const userId = socket.user._id.toString();
    const userRoom = `user:${userId}`;

    try {
        // Join the user's personal room.
        socket.join(userRoom);

        // Update online status.
        await User.findByIdAndUpdate(userId, {
            $set: {
                isOnline: true
            }
        });

        // Notify connected clients about online status.
        io.emit("user_status", {
            userId,
            isOnline: true,
            lastSeen: null
        });

        console.log(
            `User connected to ReLive: ${userId}`
        );

    } catch (error) {
        console.error(
            "Socket connection error:",
            error.message
        );
    }

    /* =========================
       HANDLE DISCONNECTION
    ========================= */

    socket.on("disconnect", async function () {
        try {
            // Check whether the user has another
            // active connection (another tab/device).
            const remainingSockets = await io
                .in(userRoom)
                .fetchSockets();

            if (remainingSockets.length === 0) {
                const lastSeen = new Date();

                await User.findByIdAndUpdate(userId, {
                    $set: {
                        isOnline: false,
                        lastSeen
                    }
                });

                io.emit("user_status", {
                    userId,
                    isOnline: false,
                    lastSeen
                });
            }

            console.log(
                `User disconnected from ReLive: ${userId}`
            );

        } catch (error) {
            console.error(
                "Socket disconnection error:",
                error.message
            );
        }
    });
});


/* =========================
   API ROUTES
========================= */

app.use("/api/items", itemRoutes);

app.use("/api/repairs", repairRoutes);

app.use("/api/scrap", scrapRoutes);

app.use("/api/auth", authRoutes);

app.use("/api/purchase-requests", purchaseRequestRoutes);

app.use("/api/chats", chatRoutes);

app.use("/api/notifications", notificationRoutes);


/* =========================
   HOME ROUTE
========================= */

app.get("/", function (req, res) {
    res.status(200).json({
        message: "ReLive backend is running!",
        status: "Online",
        features: [
            "Authentication",
            "Marketplace",
            "Purchase Requests",
            "Repair Requests",
            "Scrap Requests",
            "Real-time Chat",
            "Notifications",
            "Online Status"
        ]
    });
});


/* =========================
   ERROR HANDLER
========================= */


app.use(function (err, req, res, next) {
    console.error("Server error:", err);

    let statusCode = err.status || 500;
    let message = err.message || "Internal server error.";

    if (err.code === "LIMIT_FILE_SIZE") {
        statusCode = 400;
        message = "Image size must not exceed 5 MB.";
    }

    if (message.includes("Only JPG")) {
        statusCode = 400;
    }

    res.status(statusCode).json({
        message: message
    });
});


/* =========================
   DATABASE CONNECTION
   AND SERVER START
========================= */

const PORT = process.env.PORT || 5000;

if (!process.env.MONGO_URI) {
    console.error("MONGO_URI is missing from environment variables.");
    process.exit(1);
}

if (!process.env.JWT_SECRET) {
    console.error("JWT_SECRET is missing from environment variables.");
    process.exit(1);
}

mongoose.connect(process.env.MONGO_URI)
    .then(function () {
        console.log("MongoDB connected successfully");

        server.listen(PORT, function () {
            console.log(
                `ReLive server running on http://localhost:${PORT}`
            );

            console.log(
                "Socket.IO real-time communication is ready."
            );
        });
    })
    .catch(function (error) {
        console.error(
            "MongoDB connection failed:",
            error.message
        );

        process.exit(1);
    });
