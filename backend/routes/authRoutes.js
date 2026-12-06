
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

/* =========================
   REGISTER - SEND GMAIL OTP
========================= */

const crypto = require("crypto");
const nodemailer = require("nodemailer");
const PendingRegistration = require("../models/PendingRegistration");

const gmailTransporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: process.env.GMAIL_USER,
        pass: (process.env.GMAIL_APP_PASSWORD || "").replace(/\s/g, "")
    }
});

router.post("/register", async function (req, res) {
    try {
        const { name, email, password, role } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({ message: "Please fill in all required fields." });
        }
        if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string") {
            return res.status(400).json({ message: "Invalid registration details." });
        }

        const cleanName = name.trim();
        const cleanEmail = email.toLowerCase().trim();

        if (!cleanName || cleanName.length > 100) {
            return res.status(400).json({ message: "Please enter a valid name." });
        }
        if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@gmail\.com$/i.test(cleanEmail)) {
            return res.status(400).json({ message: "Please use a valid Gmail address ending in @gmail.com." });
        }
        if (password.length < 6 || password.length > 128) {
            return res.status(400).json({ message: "Password must contain 6 to 128 characters." });
        }

        const allowedRoles = ["user", "repair_provider", "scrap_collector"];
        const selectedRole = role || "user";
        if (!allowedRoles.includes(selectedRole)) {
            return res.status(400).json({ message: "Invalid registration role." });
        }

        if (await User.findOne({ email: cleanEmail })) {
            return res.status(409).json({ message: "Email is already registered." });
        }

        if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
            console.error("GMAIL_USER or GMAIL_APP_PASSWORD is missing from environment variables.");
            return res.status(500).json({ message: "Email verification is not configured on the server." });
        }

        const otp = crypto.randomInt(100000, 1000000).toString();
        const otpHash = await bcrypt.hash(otp, 10);
        const hashedPassword = await bcrypt.hash(password, 10);
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

        await PendingRegistration.findOneAndDelete({ email: cleanEmail });
        await PendingRegistration.create({
            name: cleanName,
            email: cleanEmail,
            password: hashedPassword,
            role: selectedRole,
            otpHash,
            attempts: 0,
            expiresAt
        });

        try {
            await gmailTransporter.sendMail({
                from: `ReLive <${process.env.GMAIL_USER}>`,
                to: cleanEmail,
                subject: "Your ReLive email verification code",
                text: `Your ReLive verification code is ${otp}. It expires in 5 minutes. If you did not request this, ignore this email.`,
                html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px"><h2 style="color:#1f6f4a">Verify your ReLive account</h2><p>Use this code to verify your Gmail address:</p><div style="font-size:32px;font-weight:bold;letter-spacing:8px;padding:16px;background:#f1f6f2;text-align:center;border-radius:8px">${otp}</div><p>This code expires in 5 minutes.</p><p>If you did not request this, you can ignore this email.</p></div>`
            });
        } catch (mailError) {
            await PendingRegistration.findOneAndDelete({ email: cleanEmail });
            console.error("Gmail OTP delivery error:", mailError);
            return res.status(502).json({ message: "Could not send the verification email. Check the Gmail SMTP settings and try again." });
        }

        return res.status(200).json({
            message: "A 6-digit verification code has been sent to your Gmail. It expires in 5 minutes.",
            email: cleanEmail
        });

    } catch (error) {
        console.error("Registration OTP error:", error);
        return res.status(500).json({ message: "Could not start registration." });
    }
});

/* =========================
   VERIFY GMAIL OTP + CREATE ACCOUNT
========================= */

router.post("/verify-otp", async function (req, res) {
    try {
        const { email, otp } = req.body;
        if (typeof email !== "string" || typeof otp !== "string" || !/^[0-9]{6}$/.test(otp)) {
            return res.status(400).json({ message: "Enter a valid email and 6-digit OTP." });
        }

        const cleanEmail = email.toLowerCase().trim();
        const pending = await PendingRegistration.findOne({ email: cleanEmail });
        if (!pending || pending.expiresAt <= new Date()) {
            if (pending) await PendingRegistration.deleteOne({ _id: pending._id });
            return res.status(400).json({ message: "OTP has expired or no verification is pending. Please register again." });
        }

        if (pending.attempts >= 5) {
            await PendingRegistration.deleteOne({ _id: pending._id });
            return res.status(429).json({ message: "Too many incorrect attempts. Please register again." });
        }

        const otpIsValid = await bcrypt.compare(otp, pending.otpHash);
        if (!otpIsValid) {
            pending.attempts += 1;
            await pending.save();
            return res.status(400).json({ message: `Incorrect OTP. ${5 - pending.attempts} attempts remaining.` });
        }

        const existingUser = await User.findOne({ email: cleanEmail });
        if (existingUser) {
            await PendingRegistration.deleteOne({ _id: pending._id });
            return res.status(409).json({ message: "Email is already registered." });
        }

        const newUser = await User.create({
            name: pending.name,
            email: pending.email,
            password: pending.password,
            role: pending.role,
            isOnline: false,
            lastSeen: null
        });

        await PendingRegistration.deleteOne({ _id: pending._id });

        return res.status(201).json({
            message: "Gmail verified. Registration successful! Please login.",
            user: { id: newUser._id, name: newUser.name, email: newUser.email, role: newUser.role }
        });

    } catch (error) {
        console.error("OTP verification error:", error);
        if (error.code === 11000) {
            return res.status(409).json({ message: "Email is already registered." });
        }
        return res.status(500).json({ message: "Could not verify the OTP." });
    }
});


/* =========================
   LOGIN
========================= */

router.post("/login", async function (req, res) {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                message: "Please enter email and password."
            });
        }

        if (
            typeof email !== "string" ||
            typeof password !== "string"
        ) {
            return res.status(400).json({
                message: "Invalid login details."
            });
        }

        if (!process.env.JWT_SECRET) {
            console.error("JWT_SECRET is missing from environment variables.");

            return res.status(500).json({
                message: "Authentication service is not configured."
            });
        }

        const cleanEmail = email.toLowerCase().trim();

        const user = await User.findOne({
            email: cleanEmail
        });

        if (!user) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        const isPasswordValid = await bcrypt.compare(
            password,
            user.password
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        const token = jwt.sign(
            {
                userId: user._id,
                role: user.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "1d"
            }
        );

        res.status(200).json({
            message: "Login successful!",
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                isOnline: user.isOnline,
                lastSeen: user.lastSeen
            }
        });

    } catch (error) {
        console.error("Login error:", error);

        res.status(500).json({
            message: "Login failed."
        });
    }
});


/* =========================
   GET LOGGED-IN USER PROFILE
========================= */

router.get("/me", protect, async function (req, res) {
    try {
        const user = await User.findById(req.user._id)
            .select("-password");

        if (!user) {
            return res.status(404).json({
                message: "User not found."
            });
        }

        res.status(200).json({
            message: "User profile fetched successfully!",
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                isOnline: user.isOnline,
                lastSeen: user.lastSeen,
                createdAt: user.createdAt
            }
        });

    } catch (error) {
        console.error("Profile error:", error);

        res.status(500).json({
            message: "Failed to fetch user profile."
        });
    }
});


module.exports = router;
