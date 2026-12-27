
import express from "express";
import pool from "../config/database.js";
import { authenticate } from "../middleware/auth.js";

const router = express.Router();

const ALLOWED_BUCKETS = ["0-5", "6-10", "11+"];
const MAX_OVERS = 20;

// Submit a prediction for the next available over.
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
      message: "Invalid prediction details",
    });
  }

  let client;
  let transactionOpen = false;

  try {
    client = await pool.connect();

    await client.query("BEGIN");
    transactionOpen = true;

    // Lock the match and current innings.
    // This serializes prediction submission against simulator updates.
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
      transactionOpen = false;

      return res.status(404).json({
        message: "Match not found or current innings unavailable",
      });
    }

    const match = matchResult.rows[0];

    if (match.status !== "live") {
      await client.query("ROLLBACK");
      transactionOpen = false;

      return res.status(400).json({
        message: "Predictions are only available for live matches",
      });
    }

    if (inningsNo !== Number(match.current_innings)) {
      await client.query("ROLLBACK");
      transactionOpen = false;

      return res.status(400).json({
        message: "Predictions are only available for the current innings",
      });
    }

    // Determine the current over using legal deliveries.
    const legalBalls = Number(match.legal_balls || 0);
    const currentOver = Math.floor(legalBalls / 6) + 1;

    // Check whether any delivery has already occurred in this over.
    // Wides and no-balls count as deliveries for prediction locking.
    const startedResult = await client.query(
      `SELECT EXISTS (
         SELECT 1
         FROM balls
         WHERE match_id = $1
           AND innings_no = $2
           AND over_number = $3
       ) AS started`,
      [matchId, inningsNo, currentOver]
    );

    const currentOverStarted =
      startedResult.rows[0].started;

    const expectedOver = currentOverStarted
      ? currentOver + 1
      : currentOver;

    if (expectedOver > MAX_OVERS) {
      await client.query("ROLLBACK");
      transactionOpen = false;

      return res.status(400).json({
        message: "Predictions are complete for this innings",
      });
    }

    // Prevent manually submitting predictions for distant future overs.
    if (overNumber !== expectedOver) {
      await client.query("ROLLBACK");
      transactionOpen = false;

      return res.status(400).json({
        message: `You can only predict Over ${expectedOver}`,
        expectedOver,
      });
    }

    // Insert prediction.
    // The database unique constraint prevents duplicate predictions.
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
      [userId, matchId, inningsNo, overNumber, bucket]
    );

    await client.query("COMMIT");
    transactionOpen = false;

    return res.status(201).json({
      message: "Prediction submitted successfully",
      prediction: result.rows[0],
    });

  } catch (error) {
    if (transactionOpen && client) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Prediction rollback error:", rollbackError);
      }
    }

    if (error.code === "23505") {
      return res.status(409).json({
        message: "You have already predicted for this over",
      });
    }

    console.error("Prediction submission error:", error);

    return res.status(500).json({
      message: "Failed to submit prediction",
    });

  } finally {
    client?.release();
  }
});

// Get prediction leaderboard.
router.get("/:id/leaderboard", async (req, res) => {
  try {
    const matchResult = await pool.query(
      "SELECT id FROM matches WHERE id = $1",
      [req.params.id]
    );

    if (!matchResult.rows.length) {
      return res.status(404).json({
        message: "Match not found",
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
      leaderboard: result.rows,
    });

  } catch (error) {
    console.error("Leaderboard error:", error);

    return res.status(500).json({
      message: "Failed to fetch leaderboard",
    });
  }
});

export default router;
