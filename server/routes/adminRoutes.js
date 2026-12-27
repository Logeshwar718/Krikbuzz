
import express from "express";
import { authenticate } from "../middleware/auth.js";
import { simulateBall } from "../services/simulator.js";

const router = express.Router();

// POST /api/matches/:id/simulate
router.post("/:id/simulate", authenticate, async (req, res) => {
    try {
        // Only administrators can simulate deliveries.
        if (req.user.role !== "admin") {
            return res.status(403).json({
                message: "Admin access required"
            });
        }

        const matchId = req.params.id;

        // The current simulator is configured specifically for demo.
        if (matchId !== "demo") {
            return res.status(400).json({
                message: "Only the demo match is supported by this simulator"
            });
        }

        const ball = await simulateBall();

        if (!ball) {
            return res.status(409).json({
                message: "Match is not live or innings is completed"
            });
        }

        return res.status(201).json({
            message: "Ball simulated successfully",
            ball
        });

    } catch (error) {
        console.error("Admin simulation error:", error);

        return res.status(500).json({
            message: "Unable to simulate ball"
        });
    }
});

export default router;
