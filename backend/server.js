require("dotenv").config();
const http = require("http");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { Server } = require("socket.io");
const authRoutes = require("./router/authRoutes");
const conversationRoutes = require("./router/conversationRoutes");
const adminRoutes = require("./router/adminRoutes");
const authenticateToken = require("./middleware/authMiddleware");
const registerChatSocket = require("./socket/chatSocket");
const pool = require("./db");

const app = express();
const PORT = process.env.PORT || 5000;

if (!process.env.JWT_SECRET) {
    console.warn("WARNING: JWT_SECRET is not set in environment variables.");
}
if (!process.env.GEMINI_API_KEY) {
    console.warn("WARNING: GEMINI_API_KEY is not set in environment variables.");
}

// Security headers
app.use(helmet());

// CORS configuration (supports comma-separated origins in FRONTEND_URL)
const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

app.use(
    cors({
        origin(origin, callback) {
            // Allow requests without an Origin header (e.g. curl, Postman, server-to-server)
            if (!origin || allowedOrigins.includes(origin)) {
                return callback(null, true);
            }
            return callback(new Error("Not allowed by CORS"));
        },
        methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"],
    })
);

// Limit JSON payload size
app.use(express.json({ limit: "100kb" }));

// Rate limiters
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many authentication attempts. Please try again later.",
    },
});

const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many requests. Please slow down and try again.",
    },
});

// Root info route
app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "AI Chatbot API is running",
        health: "/api/health",
    });
});

// Health check API
app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "AI Chatbot API is running",
    });
});

app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/conversations", apiLimiter, conversationRoutes);
app.use("/api/admin", apiLimiter, adminRoutes);

// Public category status endpoint (returns non-sensitive category metadata & enabled status)
app.get("/api/categories", async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT id, name, is_enabled FROM bot_categories ORDER BY id ASC`
        );
        return res.status(200).json({
            success: true,
            categories: result.rows,
        });
    } catch (error) {
        console.error("Fetch categories error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to fetch categories.",
        });
    }
});

// Protected test endpoint
app.get("/api/protected", authenticateToken, (req, res) => {
    res.status(200).json({
        success: true,
        message: "Protected route accessed successfully.",
        user: req.user,
    });
});

// 404 handler for unknown routes
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Route not found.",
    });
});

// Global error handler
app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
        return res.status(400).json({
            success: false,
            message: "Invalid JSON payload.",
        });
    }

    if (err.message === "Not allowed by CORS") {
        return res.status(403).json({
            success: false,
            message: "Origin not allowed by CORS policy.",
        });
    }

    console.error("Unhandled server error:", err.message);
    return res.status(500).json({
        success: false,
        message: "Internal server error.",
    });
});

// Create HTTP server & attach Socket.IO
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: allowedOrigins,
        methods: ["GET", "POST", "PATCH", "DELETE"],
        credentials: true,
    },
});

registerChatSocket(io);

// Start server
server.listen(PORT, () => {
    console.log(`Backend server running at http://localhost:${PORT}`);
});
