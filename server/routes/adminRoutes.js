
import express from "express";
import { randomUUID } from "crypto";
import pool from "../config/database.js";
import {
  authenticate,
  authorizeAdmin,
} from "../middleware/auth.js";
import { simulateBall } from "../services/simulator.js";

const router = express.Router();

router.use(authenticate, authorizeAdmin);

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

// Create 11 players for a team if the roster does not already exist.
async function ensureTeamPlayers(client, matchId, teamName) {
  const existing = await client.query(
    `SELECT COUNT(*)::int AS count
     FROM match_players
     WHERE match_id = $1 AND team_name = $2`,
    [matchId, teamName]
  );

  if (Number(existing.rows[0].count) === 11) {
    return;
  }

  const roles = [
    "Wicketkeeper",
    "Batter",
    "Batter",
    "Batter",
    "Batter",
    "All-rounder",
    "All-rounder",
    "All-rounder",
    "Bowler",
    "Bowler",
    "Bowler",
  ];

  for (let i = 0; i < 11; i += 1) {
    await client.query(
      `INSERT INTO match_players (
         match_id,
         team_name,
         player_number,
         player_name,
         role,
         avatar_seed
       )
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (match_id, team_name, player_number)
       DO NOTHING`,
      [
        matchId,
        teamName,
        i + 1,
        `${teamName} Player ${i + 1}`,
        roles[i],
        i + 1 + (teamName === "MI" ? 11 : 0),
      ]
    );
  }
}

// POST /api/matches
// Create a new upcoming match.
router.post("/", async (req, res) => {
  const client = await pool.connect();

  try {
    const team1 = cleanText(req.body?.team1);
    const team2 = cleanText(req.body?.team2);
    const venue = cleanText(req.body?.venue);

    if (!team1 || !team2 || !venue) {
      return res.status(400).json({
        message: "Team 1, Team 2 and venue are required",
      });
    }

    if (
      team1.length > 100 ||
      team2.length > 100 ||
      venue.length > 150
    ) {
      return res.status(400).json({
        message: "One or more fields exceed the allowed length",
      });
    }

    if (team1.toLowerCase() === team2.toLowerCase()) {
      return res.status(400).json({
        message: "Both teams must be different",
      });
    }

    const matchId = `match-${randomUUID()}`;

    await client.query("BEGIN");

    const result = await client.query(
      `INSERT INTO matches (
         id,
         team1,
         team2,
         venue,
         status,
         current_innings,
         current_over
       )
       VALUES ($1, $2, $3, $4, 'upcoming', 1, 0)
       RETURNING id, team1, team2, venue, status,
                 current_innings, current_over`,
      [matchId, team1, team2, venue]
    );

    // Prepare both playing XIs immediately.
    await ensureTeamPlayers(client, matchId, team1);
    await ensureTeamPlayers(client, matchId, team2);

    await client.query("COMMIT");

    return res.status(201).json({
      message: "Match and playing XIs created successfully",
      match: result.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Create match error:", error);

    return res.status(500).json({
      message: "Unable to create match",
    });
  } finally {
    client.release();
  }
});

// PUT /api/matches/:id
// Edit an upcoming match.
router.put("/:id", async (req, res) => {
  try {
    const team1 = cleanText(req.body?.team1);
    const team2 = cleanText(req.body?.team2);
    const venue = cleanText(req.body?.venue);

    if (!team1 || !team2 || !venue) {
      return res.status(400).json({
        message: "Team 1, Team 2 and venue are required",
      });
    }

    if (
      team1.toLowerCase() === team2.toLowerCase() ||
      team1.length > 100 ||
      team2.length > 100 ||
      venue.length > 150
    ) {
      return res.status(400).json({
        message: "Please provide valid, different team names and venue",
      });
    }

    const result = await pool.query(
      `UPDATE matches
       SET team1 = $1, team2 = $2, venue = $3
       WHERE id = $4 AND status = 'upcoming'
       RETURNING id, team1, team2, venue, status`,
      [team1, team2, venue, req.params.id]
    );

    if (!result.rows.length) {
      const exists = await pool.query(
        "SELECT id FROM matches WHERE id = $1",
        [req.params.id]
      );

      return res.status(exists.rows.length ? 409 : 404).json({
        message: exists.rows.length
          ? "Only upcoming matches can be edited"
          : "Match not found",
      });
    }

    return res.json({
      message: "Match updated successfully",
      match: result.rows[0],
    });
  } catch (error) {
    console.error("Update match error:", error);

    return res.status(500).json({
      message: "Unable to update match",
    });
  }
});

// PATCH /api/matches/:id/status
// Start or complete a match.
router.patch("/:id/status", async (req, res) => {
  const client = await pool.connect();

  try {
    const status = cleanText(req.body?.status).toLowerCase();

    if (!["live", "completed"].includes(status)) {
      return res.status(400).json({
        message: "Status must be live or completed",
      });
    }

    await client.query("BEGIN");

    const matchResult = await client.query(
      `SELECT *
       FROM matches
       WHERE id = $1
       FOR UPDATE`,
      [req.params.id]
    );

    if (!matchResult.rows.length) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        message: "Match not found",
      });
    }

    const match = matchResult.rows[0];

    if (status === "live") {
      if (match.status !== "upcoming") {
        await client.query("ROLLBACK");

        return res.status(409).json({
          message: "Only upcoming matches can be started",
        });
      }

      const tossWinner = cleanText(
        req.body?.tossWinner
      );

      const tossDecision = cleanText(
        req.body?.tossDecision
      ).toLowerCase();

      // Support the older battingTeam request as a fallback.
      const requestedBattingTeam = cleanText(
        req.body?.battingTeam
      );

      let winner = tossWinner;
      let decision = tossDecision;

      if (!winner && requestedBattingTeam) {
        winner = requestedBattingTeam;
        decision = "bat";
      }

      winner = winner || match.team1;
      decision = decision || "bat";

      if (![match.team1, match.team2].includes(winner)) {
        await client.query("ROLLBACK");

        return res.status(400).json({
          message: "Toss winner must be one of the two match teams",
        });
      }

      if (!["bat", "bowl"].includes(decision)) {
        await client.query("ROLLBACK");

        return res.status(400).json({
          message: "Toss decision must be bat or bowl",
        });
      }

      const battingTeam =
        decision === "bat"
          ? winner
          : winner === match.team1
            ? match.team2
            : match.team1;

      const bowlingTeam =
        battingTeam === match.team1
          ? match.team2
          : match.team1;

      // Ensure both teams have exactly 11 player records.
      await ensureTeamPlayers(client, match.id, match.team1);
      await ensureTeamPlayers(client, match.id, match.team2);

      await client.query(
        `INSERT INTO innings (
           match_id,
           innings_no,
           batting_team,
           bowling_team,
           runs,
           wickets,
           legal_balls
         )
         VALUES ($1, 1, $2, $3, 0, 0, 0)`,
        [match.id, battingTeam, bowlingTeam]
      );

      await client.query(
        `UPDATE matches
         SET status = 'live',
             current_innings = 1,
             current_over = 0,
             toss_winner = $1,
             toss_decision = $2
         WHERE id = $3`,
        [winner, decision, match.id]
      );

      await client.query("COMMIT");

      return res.json({
        message: "Match started successfully",
        status: "live",
        tossWinner: winner,
        tossDecision: decision,
        battingTeam,
        bowlingTeam,
      });
    }

    if (match.status !== "live") {
      await client.query("ROLLBACK");

      return res.status(409).json({
        message: "Only live matches can be completed",
      });
    }

    await client.query(
      "UPDATE matches SET status = 'completed' WHERE id = $1",
      [match.id]
    );

    await client.query("COMMIT");

    return res.json({
      message: "Match completed successfully",
      status: "completed",
    });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Transaction rollback error:", rollbackError);
    }

    console.error("Change match status error:", error);

    return res.status(500).json({
      message: "Unable to change match status",
    });
  } finally {
    client.release();
  }
});

// DELETE /api/matches/:id
// Only unused upcoming matches can be deleted.
router.delete("/:id", async (req, res) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const matchResult = await client.query(
      `SELECT id, status
       FROM matches
       WHERE id = $1
       FOR UPDATE`,
      [req.params.id]
    );

    if (!matchResult.rows.length) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        message: "Match not found",
      });
    }

    if (matchResult.rows[0].status !== "upcoming") {
      await client.query("ROLLBACK");

      return res.status(409).json({
        message: "Only upcoming matches can be deleted",
      });
    }

    const related = await client.query(
      `SELECT
         EXISTS(SELECT 1 FROM balls WHERE match_id = $1) AS has_balls,
         EXISTS(SELECT 1 FROM innings WHERE match_id = $1) AS has_innings,
         EXISTS(SELECT 1 FROM predictions WHERE match_id = $1) AS has_predictions,
         EXISTS(SELECT 1 FROM chat_messages WHERE match_id = $1) AS has_chat`,
      [req.params.id]
    );

    const data = related.rows[0];

    if (
      data.has_balls ||
      data.has_innings ||
      data.has_predictions ||
      data.has_chat
    ) {
      await client.query("ROLLBACK");

      return res.status(409).json({
        message: "This match contains related data and cannot be deleted",
      });
    }

    await client.query(
      "DELETE FROM matches WHERE id = $1",
      [req.params.id]
    );

    await client.query("COMMIT");

    return res.json({
      message: "Match deleted successfully",
    });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Transaction rollback error:", rollbackError);
    }

    console.error("Delete match error:", error);

    return res.status(500).json({
      message: "Unable to delete match",
    });
  } finally {
    client.release();
  }
});

// POST /api/matches/:id/simulate
// Manually simulate a delivery for the demo match.
router.post("/:id/simulate", async (req, res) => {
  try {
    if (req.params.id !== "demo") {
      return res.status(400).json({
        message: "Only the demo match is supported by this simulator",
      });
    }

    const ball = await simulateBall(req.params.id);

    if (!ball) {
      return res.status(409).json({
        message: "Match is not live or innings is completed",
      });
    }

    return res.status(201).json({
      message: "Ball simulated successfully",
      ball,
    });
  } catch (error) {
    console.error("Admin simulation error:", error);

    return res.status(500).json({
      message: "Unable to simulate ball",
    });
  }
});

export default router;
