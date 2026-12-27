
import express from "express";
import pool from "../config/database.js";

const router = express.Router();

function formatInnings(item) {
  const legalBalls = Number(item.legal_balls || 0);

  return {
    ...item,
    innings_no: Number(item.innings_no),
    runs: Number(item.runs || 0),
    wickets: Number(item.wickets || 0),
    legal_balls: legalBalls,
    overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
  };
}

function calculateMatchResult(match, innings) {
  if (match.status !== "completed" || innings.length < 2) {
    return null;
  }

  const first = innings.find((item) => item.innings_no === 1);
  const second = innings.find((item) => item.innings_no === 2);

  if (!first || !second) return null;

  if (first.runs === second.runs) {
    return {
      status: "tied",
      winner: null,
      message: "Match tied",
    };
  }

  if (second.runs > first.runs) {
    return {
      status: "completed",
      winner: second.batting_team,
      message: `${second.batting_team} won by ${Math.max(
        0,
        10 - second.wickets
      )} wickets`,
    };
  }

  return {
    status: "completed",
    winner: first.batting_team,
    message: `${first.batting_team} won by ${
      first.runs - second.runs
    } runs`,
  };
}

function getBowlerRuns(ball) {
  const totalRuns = Number(ball.total_runs || 0);
  const extras = Number(ball.extras || 0);

  // Byes and leg-byes are not charged to the bowler.
  if (
    ball.extra_type === "bye" ||
    ball.extra_type === "leg-bye"
  ) {
    return totalRuns - extras;
  }

  return totalRuns;
}

function calculateMaidens(playerBalls) {
  const overs = new Map();

  for (const ball of playerBalls) {
    if (!ball.is_legal) continue;

    const overNumber = Number(ball.over_number);

    if (!overs.has(overNumber)) {
      overs.set(overNumber, {
        legalBalls: 0,
        runs: 0,
      });
    }

    const over = overs.get(overNumber);

    over.legalBalls += 1;
    over.runs += getBowlerRuns(ball);
  }

  let maidens = 0;

  for (const over of overs.values()) {
    if (over.legalBalls === 6 && over.runs === 0) {
      maidens += 1;
    }
  }

  return maidens;
}

function calculatePlayerFigures(
  players,
  balls,
  inningsNo,
  teamName,
  isBatting
) {
  const teamPlayers = players.filter(
    (player) => player.team_name === teamName
  );

  const figures = teamPlayers.map((player) => {
    const playerBalls = balls.filter((ball) => {
      if (Number(ball.innings_no) !== Number(inningsNo)) {
        return false;
      }

      return isBatting
        ? ball.batter === player.player_name
        : ball.bowler === player.player_name;
    });

    if (isBatting) {
      const batterRuns = playerBalls.reduce(
        (sum, ball) => sum + Number(ball.batter_runs || 0),
        0
      );

      // A no-ball counts as a ball faced; a wide does not.
      const ballsFaced = playerBalls.filter(
        (ball) => ball.extra_type !== "wide"
      ).length;

      const fours = playerBalls.filter(
        (ball) => Number(ball.batter_runs) === 4
      ).length;

      const sixes = playerBalls.filter(
        (ball) => Number(ball.batter_runs) === 6
      ).length;

      const dismissal = playerBalls.find(
        (ball) => Boolean(ball.is_wicket)
      );

      const hasBatted = playerBalls.length > 0;

      return {
        ...player,
        runs: batterRuns,
        balls: ballsFaced,
        fours,
        sixes,
        strike_rate:
          ballsFaced > 0
            ? Number(
                ((batterRuns / ballsFaced) * 100).toFixed(2)
              )
            : 0,
        out: Boolean(dismissal),
        did_not_bat: !hasBatted,
        dismissal: dismissal
          ? dismissal.wicket_type || "out"
          : hasBatted
            ? "not out"
            : "did not bat",
      };
    }

    const legalBalls = playerBalls.filter(
      (ball) => Boolean(ball.is_legal)
    ).length;

    const runsConceded = playerBalls.reduce(
      (sum, ball) => sum + getBowlerRuns(ball),
      0
    );

    const wickets = playerBalls.filter(
      (ball) =>
        Boolean(ball.is_wicket) &&
        ![
          "run out",
          "retired hurt",
          "retired out",
          "obstructing the field",
        ].includes(
          String(ball.wicket_type || "").toLowerCase()
        )
    ).length;

    return {
      ...player,
      overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
      legal_balls: legalBalls,
      maidens: calculateMaidens(playerBalls),
      runs: runsConceded,
      wickets,
      economy:
        legalBalls > 0
          ? Number(
              ((runsConceded / legalBalls) * 6).toFixed(2)
            )
          : 0,
    };
  });

  if (isBatting) {
    // Players who faced deliveries first appear first.
    // Players who have not batted remain at the bottom.
    figures.sort((a, b) => {
      if (a.did_not_bat !== b.did_not_bat) {
        return a.did_not_bat ? 1 : -1;
      }

      return a.player_number - b.player_number;
    });
  }

  return figures;
}

async function getMatchDetails(matchId) {
  const matchResult = await pool.query(
    `SELECT
       m.id,
       m.team1,
       m.team2,
       m.status,
       m.venue,
       m.current_innings,
       m.current_over,
       m.toss_winner,
       m.toss_decision,
       COALESCE(i.runs, 0) AS runs,
       COALESCE(i.wickets, 0) AS wickets,
       COALESCE(i.legal_balls, 0) AS legal_balls
     FROM matches m
     LEFT JOIN innings i
       ON i.match_id = m.id
      AND i.innings_no = m.current_innings
     WHERE m.id = $1`,
    [matchId]
  );

  if (!matchResult.rows.length) return null;

  const match = matchResult.rows[0];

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
    [matchId]
  );

  const playersResult = await pool.query(
    `SELECT
       id,
       match_id,
       team_name,
       player_number,
       player_name,
       role,
       avatar_seed
     FROM match_players
     WHERE match_id = $1
     ORDER BY team_name, player_number`,
    [matchId]
  );

  const ballsResult = await pool.query(
    `SELECT
       seq,
       innings_no,
       over_number,
       ball_number,
       batter,
       bowler,
       batter_runs,
       extras,
       extra_type,
       total_runs,
       is_legal,
       is_wicket,
       wicket_type
     FROM balls
     WHERE match_id = $1
     ORDER BY seq ASC`,
    [matchId]
  );

  const innings = inningsResult.rows.map(formatInnings);
  const players = playersResult.rows;
  const allBalls = ballsResult.rows;

  const scorecards = innings.map((item) => ({
    innings_no: item.innings_no,
    batting_team: item.batting_team,
    bowling_team: item.bowling_team,
    runs: item.runs,
    wickets: item.wickets,
    legal_balls: item.legal_balls,
    overs: item.overs,

    batting: calculatePlayerFigures(
      players,
      allBalls,
      item.innings_no,
      item.batting_team,
      true
    ),

    bowling: calculatePlayerFigures(
      players,
      allBalls,
      item.innings_no,
      item.bowling_team,
      false
    ),
  }));

  const teamPlayers = {
    [match.team1]: players.filter(
      (player) => player.team_name === match.team1
    ),
    [match.team2]: players.filter(
      (player) => player.team_name === match.team2
    ),
  };

  return {
    ...match,
    current_innings: Number(match.current_innings || 0),
    current_over: Number(match.current_over || 0),
    runs: Number(match.runs),
    wickets: Number(match.wickets),
    legal_balls: Number(match.legal_balls),
    innings,
    players,
    teamPlayers,
    scorecards,
    result: calculateMatchResult(match, innings),
  };
}

// GET /api/matches
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id FROM matches ORDER BY created_at DESC`
    );

    const matches = [];

    for (const row of result.rows) {
      const match = await getMatchDetails(row.id);
      if (match) matches.push(match);
    }

    return res.json({ matches });
  } catch (error) {
    console.error("Fetch matches error:", error);

    return res.status(500).json({
      message: "Failed to fetch matches",
    });
  }
});

// GET /api/matches/:id
router.get("/:id", async (req, res) => {
  try {
    const match = await getMatchDetails(req.params.id);

    if (!match) {
      return res.status(404).json({
        message: "Match not found",
      });
    }

    return res.json({ match });
  } catch (error) {
    console.error("Fetch match details error:", error);

    return res.status(500).json({
      message: "Failed to fetch match details",
    });
  }
});

// GET /api/matches/:id/balls/recent
router.get("/:id/balls/recent", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT *
       FROM (
         SELECT *
         FROM balls
         WHERE match_id = $1
         ORDER BY seq DESC
         LIMIT 30
       ) recent_balls
       ORDER BY seq ASC`,
      [req.params.id]
    );

    return res.json({ balls: result.rows });
  } catch (error) {
    console.error("Recent balls error:", error);

    return res.status(500).json({
      message: "Failed to fetch recent deliveries",
    });
  }
});

// GET /api/matches/:id/balls?since=0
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
       WHERE match_id = $1 AND seq > $2
       ORDER BY seq ASC`,
      [req.params.id, since]
    );

    return res.json({ balls: result.rows });
  } catch (error) {
    console.error("Fetch balls error:", error);

    return res.status(500).json({
      message: "Failed to fetch deliveries",
    });
  }
});

export default router;
