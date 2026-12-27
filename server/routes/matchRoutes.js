
import express from "express";
import pool from "../config/database.js";

const router = express.Router();

// Calculate match result from innings scores.
function calculateMatchResult(match, innings) {
  if (match.status !== "completed" || innings.length < 2) {
    return null;
  }

  const firstInnings = innings.find(
    (item) => Number(item.innings_no) === 1
  );

  const secondInnings = innings.find(
    (item) => Number(item.innings_no) === 2
  );

  if (!firstInnings || !secondInnings) {
    return null;
  }

  const firstRuns = Number(firstInnings.runs);
  const secondRuns = Number(secondInnings.runs);

  if (firstRuns === secondRuns) {
    return {
      status: "tied",
      winner: null,
      message: "Match tied",
    };
  }

  if (secondRuns > firstRuns) {
    const wicketsRemaining = 10 - Number(secondInnings.wickets);

    return {
      status: "completed",
      winner: secondInnings.batting_team,
      message: `${secondInnings.batting_team} won by ${wicketsRemaining} wickets`,
    };
  }

  return {
    status: "completed",
    winner: firstInnings.batting_team,
    message: `${firstInnings.batting_team} won by ${firstRuns - secondRuns} runs`,
  };
}

// Get all matches with current innings score and both innings scorecards.
router.get("/", async (req, res) => {
  try {
    const matchesResult = await pool.query(`
      SELECT
        m.id,
        m.team1,
        m.team2,
        m.status,
        m.venue,
        m.current_innings,
        m.current_over,
        COALESCE(i.runs, 0) AS runs,
        COALESCE(i.wickets, 0) AS wickets,
        COALESCE(i.legal_balls, 0) AS legal_balls
      FROM matches m
      LEFT JOIN innings i
        ON i.match_id = m.id
        AND i.innings_no = m.current_innings
      ORDER BY m.created_at DESC
    `);

    const matches = [];

    for (const match of matchesResult.rows) {
      const inningsResult = await pool.query(
        `SELECT
           innings_no,
           batting_team,
           bowling_team,
           runs,
           wickets,
           legal_balls
         FROM innings
         WHERE match_id = $1
         ORDER BY innings_no ASC`,
        [match.id]
      );

      const innings = inningsResult.rows.map((item) => ({
        ...item,
        innings_no: Number(item.innings_no),
        runs: Number(item.runs),
        wickets: Number(item.wickets),
        legal_balls: Number(item.legal_balls),
        overs: `${Math.floor(Number(item.legal_balls) / 6)}.${Number(item.legal_balls) % 6}`,
      }));

      matches.push({
        ...match,
        current_innings: Number(match.current_innings),
        current_over: Number(match.current_over),
        runs: Number(match.runs),
        wickets: Number(match.wickets),
        legal_balls: Number(match.legal_balls),
        innings,
        result: calculateMatchResult(match, innings),
      });
    }

    res.json({
      matches,
    });

  } catch (error) {
    console.error("Fetch matches error:", error);

    res.status(500).json({
      message: "Failed to fetch matches",
    });
  }
});

// Get recent deliveries.
router.get("/:id/balls/recent", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT *
       FROM (
         SELECT *
         FROM balls
         WHERE match_id = $1
         ORDER BY seq DESC
         LIMIT 6
       ) recent_balls
       ORDER BY seq ASC`,
      [req.params.id]
    );

    res.json({
      balls: result.rows,
    });

  } catch (error) {
    console.error("Recent balls error:", error);

    res.status(500).json({
      message: "Failed to fetch recent deliveries",
    });
  }
});

// Get deliveries after a sequence number.
router.get("/:id/balls", async (req, res) => {
  try {
    const since = Number(req.query.since || 0);

    if (!Number.isSafeInteger(since) || since < 0) {
      return res.status(400).json({
        message: "Invalid sequence number",
      });
    }

    const result = await pool.query(
      `SELECT *
       FROM balls
       WHERE match_id = $1
         AND seq > $2
       ORDER BY seq ASC`,
      [req.params.id, since]
    );

    res.json({
      balls: result.rows,
    });

  } catch (error) {
    console.error("Fetch balls error:", error);

    res.status(500).json({
      message: "Failed to fetch deliveries",
    });
  }
});

export default router;
