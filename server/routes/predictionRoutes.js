
import express from "express";
import pool from "../config/database.js";
import { authenticate } from "../middleware/auth.js";

const router = express.Router();

const ALLOWED_BUCKETS = ["0-5", "6-10", "11+"];
const MAX_OVERS = 20;

// Submit a prediction
router.post("/:id/predictions", authenticate, async (req, res) => {
    const matchId = req.params.id;
    const userId = req.user.id;

    const { innings, over, bucket } = req.body;

    const inningsNo = Number(innings);
    const overNumber = Number(over);

    if (
        !Number.isInteger(inningsNo) ||
        inningsNo < 1 ||
        !Number.isInteger(overNumber) ||
        overNumber < 1 ||
        overNumber > MAX_OVERS ||
        !ALLOWED_BUCKETS.includes(bucket)
    ) {
        return res.status(400).json({
            message: "Invalid prediction details"
        });
    }

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        // Lock the match and current innings during validation.
        const matchResult = await client.query(
            `SELECT
                m.status,
                m.current_innings,
                i.legal_balls
             FROM matches m
             JOIN innings i
               ON i.match_id = m.id
              AND i.innings_no = m.current_innings
             WHERE m.id = $1
             FOR UPDATE OF m, i`,
            [matchId]
        );

        if (!matchResult.rows.length) {
            await client.query("ROLLBACK");

            return res.status(404).json({
                message: "Match not found"
            });
        }

        const match = matchResult.rows[0];

        if (match.status !== "live") {
            await client.query("ROLLBACK");

            return res.status(400).json({
                message: "Predictions are only available for live matches"
            });
        }

        if (inningsNo !== Number(match.current_innings)) {
            await client.query("ROLLBACK");

            return res.status(400).json({
                message: "Predictions are only available for the current innings"
            });
        }

        // Lock the current over as soon as its first ball begins.
        const legalBalls = Number(match.legal_balls || 0);
        const startedOvers = Math.ceil(legalBalls / 6);

        if (overNumber <= startedOvers) {
            await client.query("ROLLBACK");

            return res.status(400).json({
                message: "This over has already started or finished. Predictions are locked."
            });
        }

        const result = await client.query(
            `INSERT INTO predictions (
                user_id,
                match_id,
                innings_no,
                over_number,
                bucket,
                points
            )
            VALUES ($1, $2, $3, $4, $5, 0)
            RETURNING
                id,
                match_id,
                innings_no,
                over_number,
                bucket,
                points,
                created_at`,
            [
                userId,
                matchId,
                inningsNo,
                overNumber,
                bucket
            ]
        );

        await client.query("COMMIT");

        return res.status(201).json({
            message: "Prediction submitted successfully",
            prediction: result.rows[0]
        });

    } catch (error) {
        await client.query("ROLLBACK");

        if (error.code === "23505") {
            return res.status(409).json({
                message: "You have already predicted for this over"
            });
        }

        console.error("Prediction submission error:", error);

        return res.status(500).json({
            message: "Failed to submit prediction"
        });

    } finally {
        client.release();
    }
});

// Get match leaderboard
router.get("/:id/leaderboard", async (req, res) => {
    try {
        const matchResult = await pool.query(
            "SELECT id FROM matches WHERE id = $1",
            [req.params.id]
        );

        if (!matchResult.rows.length) {
            return res.status(404).json({
                message: "Match not found"
            });
        }

        const result = await pool.query(
            `SELECT
                u.id AS user_id,
                u.name,
                COALESCE(SUM(p.points), 0)::INTEGER AS points,
                COUNT(p.id)::INTEGER AS predictions
             FROM users u
             JOIN predictions p
               ON p.user_id = u.id
             WHERE p.match_id = $1
             GROUP BY u.id, u.name
             ORDER BY
                points DESC,
                predictions DESC,
                u.name ASC
             LIMIT 100`,
            [req.params.id]
        );

        return res.json({
            leaderboard: result.rows
        });

    } catch (error) {
        console.error("Leaderboard error:", error);

        return res.status(500).json({
            message: "Failed to fetch leaderboard"
        });
    }
});

export default router;
