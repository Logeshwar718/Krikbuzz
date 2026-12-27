import "dotenv/config";
import express from "express";
import cors from "cors";
import http from "http";

import pool from "./config/database.js";

import authRoutes from "./routes/auth.js";
import matchRoutes from "./routes/matchRoutes.js";
import predictionRoutes from "./routes/predictionRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import pushRoutes from "./routes/pushRoutes.js";

import { startDemoSimulator } from "./services/simulator.js";
import { attachWebSocket } from "./services/websocket.js";

const app = express();

// Allowed frontend origins
const allowedOrigins = [
    "http://localhost:5173",
    "https://krikbuzz-new.vercel.app"
];

// CORS configuration
app.use(
    cors({
        origin: (origin, callback) => {
            // Allow requests without an origin (health checks, server-to-server requests)
            if (!origin) {
                return callback(null, true);
            }

            if (allowedOrigins.includes(origin)) {
                return callback(null, true);
            }

            console.warn(`Blocked by CORS: ${origin}`);
            return callback(new Error("Not allowed by CORS"));
        },
        credentials: true,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"]
    })
);

// Parse JSON request bodies
app.use(express.json());

// Root route
app.get("/", (req, res) => {
    res.send("Krikbuzz Live API is running");
});

// API health check
app.get("/api/health", (req, res) => {
    res.json({
        status: "ok",
        message: "Krikbuzz Live backend is running"
    });
});

// Database health check
app.get("/api/db-health", async (req, res) => {
    try {
        await pool.query("SELECT 1");

        res.json({
            status: "Database connected"
        });
    } catch (error) {
        console.error("Database health check failed:", error);

        res.status(500).json({
            status: "Database connection failed"
        });
    }
});

// Authentication routes
app.use("/api/auth", authRoutes);

// Match routes
app.use("/api/matches", matchRoutes);
app.use("/api/matches", predictionRoutes);
app.use("/api/matches", chatRoutes);
app.use("/api/matches", aiRoutes);
app.use("/api/matches", adminRoutes);

// Push notification routes
app.use("/api/push", pushRoutes);

// Create HTTP server
const server = http.createServer(app);

// Attach WebSocket server
attachWebSocket(server);

// Server port
const PORT = process.env.PORT || 5000;

// Start server
server.listen(PORT, () => {
    console.log(`Krikbuzz server running on port ${PORT}`);
    console.log("Allowed frontend origins:", allowedOrigins);

    startDemoSimulator();
});