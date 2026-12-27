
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

app.use(
  cors({
    origin: "http://localhost:5173",
  })
);

app.use(express.json());

app.get("/", (req, res) => {
  res.send("Krikbuzz Live API is running");
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
  });
});

app.get("/api/db-health", async (req, res) => {
  try {
    await pool.query("SELECT 1");

    res.json({
      status: "Database connected",
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      status: "Database connection failed",
    });
  }
});

app.use("/api/auth", authRoutes);

app.use("/api/matches", matchRoutes);
app.use("/api/matches", predictionRoutes);
app.use("/api/matches", chatRoutes);
app.use("/api/matches", aiRoutes);
app.use("/api/matches", adminRoutes);

app.use("/api/push", pushRoutes);

const server = http.createServer(app);

attachWebSocket(server);

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`Krikbuzz server running on port ${PORT}`);

  startDemoSimulator();
});
