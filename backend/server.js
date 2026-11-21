
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const dotenv = require("dotenv");

dotenv.config();

const itemRoutes = require("./routes/itemRoutes");
const repairRoutes = require("./routes/repairRoutes");
const scrapRoutes = require("./routes/scrapRoutes");
const authRoutes = require("./routes/authRoutes");
const purchaseRequestRoutes = require("./routes/purchaseRequestRoutes");

const app = express();

app.use(cors());
app.use(express.json());

// API ROUTES
app.use("/api/items", itemRoutes);
app.use("/api/repairs", repairRoutes);
app.use("/api/scrap", scrapRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/purchase-requests", purchaseRequestRoutes);

// HOME ROUTE
app.get("/", function (req, res) {
    res.send("ReLive backend is running!");
});

// DATABASE CONNECTION AND SERVER START
const PORT = process.env.PORT || 5000;

mongoose.connect(process.env.MONGO_URI)
    .then(function () {
        console.log("MongoDB connected successfully");

        app.listen(PORT, function () {
            console.log(
                `ReLive server running on http://localhost:${PORT}`
            );
        });
    })
    .catch(function (error) {
        console.log("MongoDB connection failed:", error.message);
    });
