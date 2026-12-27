
import pool from "../config/database.js";
import { broadcastBall } from "./websocket.js";

const INTERVAL_MS = 3000;
const MAX_OVERS = 20;
const MAX_WICKETS = 10;

let simulatorStarted = false;
let simulatorRunning = false;

function generateRuns() {
  const outcomes = [
    { runs: 0, probability: 25 },
    { runs: 1, probability: 35 },
    { runs: 2, probability: 12 },
    { runs: 3, probability: 3 },
    { runs: 4, probability: 15 },
    { runs: 6, probability: 10 },
  ];

  const random = Math.random() * 100;
  let cumulative = 0;

  for (const outcome of outcomes) {
    cumulative += outcome.probability;
    if (random < cumulative) return outcome.runs;
  }

  return 0;
}

function generateDelivery() {
  const random = Math.random() * 100;

  if (random < 4) {
    return {
      batterRuns: 0,
      extras: Math.random() < 0.2 ? 2 : 1,
      extraType: "wide",
      isLegal: false,
    };
  }

  if (random < 7) {
    return {
      batterRuns: generateRuns(),
      extras: 1,
      extraType: "no-ball",
      isLegal: false,
    };
  }

  if (random < 9) {
    return {
      batterRuns: 0,
      extras: Math.floor(Math.random() * 3) + 1,
      extraType: "bye",
      isLegal: true,
    };
  }

  if (random < 11) {
    return {
      batterRuns: 0,
      extras: Math.floor(Math.random() * 3) + 1,
      extraType: "leg-bye",
      isLegal: true,
    };
  }

  return {
    batterRuns: generateRuns(),
    extras: 0,
    extraType: null,
    isLegal: true,
  };
}

function getPredictionBucket(runs) {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}

async function evaluatePredictions(
  client,
  matchId,
  inningsNo,
  overNumber
) {
  const result = await client.query(
    `SELECT COALESCE(SUM(total_runs), 0) AS over_runs
     FROM balls
     WHERE match_id = $1
       AND innings_no = $2
       AND over_number = $3`,
    [matchId, inningsNo, overNumber]
  );

  const actualBucket = getPredictionBucket(
    Number(result.rows[0].over_runs)
  );

  const scoring = await client.query(
    `UPDATE predictions
     SET points = CASE WHEN bucket = $1 THEN 10 ELSE 0 END
     WHERE match_id = $2
       AND innings_no = $3
       AND over_number = $4`,
    [actualBucket, matchId, inningsNo, overNumber]
  );

  console.log(
    `[${matchId}] Over ${overNumber}: ${result.rows[0].over_runs} runs. ${scoring.rowCount} predictions evaluated.`
  );
}

async function getPlayers(client, matchId, teamName) {
  const result = await client.query(
    `SELECT player_number, player_name, role
     FROM match_players
     WHERE match_id = $1 AND team_name = $2
     ORDER BY player_number`,
    [matchId, teamName]
  );

  return result.rows;
}

async function getCurrentStriker(
  client,
  matchId,
  inningsNo,
  battingPlayers,
  wickets,
  legalBalls
) {
  if (!battingPlayers.length) {
    throw new Error(`No batting players found for match ${matchId}`);
  }

  const previous = await client.query(
    `SELECT batter, batter_runs, is_legal, is_wicket
     FROM balls
     WHERE match_id = $1 AND innings_no = $2
     ORDER BY seq DESC
     LIMIT 1`,
    [matchId, inningsNo]
  );

  // First two batters open the innings.
  if (!previous.rows.length) {
    return battingPlayers[0].player_name;
  }

  const last = previous.rows[0];

  // After a wicket, introduce the next unused batter.
  if (last.is_wicket) {
    const nextIndex = Math.min(wickets + 1, battingPlayers.length - 1);
    return battingPlayers[nextIndex].player_name;
  }

  const activePairStart = Math.min(
    Math.max(wickets, 0),
    battingPlayers.length - 2
  );

  const activePair = battingPlayers.slice(
    activePairStart,
    activePairStart + 2
  );

  let striker = activePair.find(
    (player) => player.player_name === last.batter
  )?.player_name;

  if (!striker) {
    striker = activePair[0].player_name;
  }

  const oddRuns = Number(last.batter_runs) % 2 === 1;
  const overEnded =
    Boolean(last.is_legal) &&
    legalBalls > 0 &&
    legalBalls % 6 === 0;

  if (oddRuns !== overEnded) {
    striker =
      activePair.find(
        (player) => player.player_name !== striker
      )?.player_name || striker;
  }

  return striker;
}

function getBowler(bowlingPlayers, overNumber) {
  if (!bowlingPlayers.length) {
    throw new Error("No bowling players found.");
  }

  // Rotate through the last six players in the bowling XI.
  const startIndex = Math.min(5, bowlingPlayers.length - 1);
  const available = bowlingPlayers.slice(startIndex);

  return available[(overNumber - 1) % available.length].player_name;
}

function createCommentary(delivery, isWicket) {
  if (isWicket) return "OUT! The batter has lost their wicket!";

  if (delivery.extraType === "wide") {
    return `Wide ball! ${delivery.extras} extra run(s).`;
  }

  if (delivery.extraType === "no-ball") {
    return `No-ball! ${delivery.batterRuns + delivery.extras} runs scored.`;
  }

  if (delivery.extraType === "bye") {
    return `${delivery.extras} bye run(s).`;
  }

  if (delivery.extraType === "leg-bye") {
    return `${delivery.extras} leg-bye run(s).`;
  }

  if (delivery.batterRuns === 4) return "FOUR! Beautiful boundary!";
  if (delivery.batterRuns === 6) return "SIX! That's gone all the way!";
  if (delivery.batterRuns === 0) return "Dot ball. Good delivery!";

  return `${delivery.batterRuns} run(s) taken.`;
}

async function startSecondInnings(client, matchId, firstInnings) {
  await client.query(
    `INSERT INTO innings (
       match_id, innings_no, batting_team, bowling_team,
       runs, wickets, legal_balls
     )
     VALUES ($1, 2, $2, $3, 0, 0, 0)
     ON CONFLICT (match_id, innings_no) DO NOTHING`,
    [
      matchId,
      firstInnings.bowling_team,
      firstInnings.batting_team,
    ]
  );

  await client.query(
    `UPDATE matches
     SET current_innings = 2, current_over = 0
     WHERE id = $1`,
    [matchId]
  );

  console.log(`[${matchId}] Second innings started.`);
}

async function completeMatch(client, matchId, firstRuns, secondRuns) {
  let result;

  if (secondRuns > firstRuns) {
    result = "Second innings team won the chase.";
  } else if (secondRuns < firstRuns) {
    result = `First innings team won by ${firstRuns - secondRuns} runs.`;
  } else {
    result = "Match tied.";
  }

  await client.query(
    "UPDATE matches SET status = 'completed' WHERE id = $1",
    [matchId]
  );

  console.log(`[${matchId}] Match completed: ${result}`);
}

export async function simulateBall(matchId = "demo") {
  const client = await pool.connect();
  let transactionOpen = false;

  try {
    await client.query("BEGIN");
    transactionOpen = true;

    const result = await client.query(
      `SELECT
         m.id,
         m.status,
         m.current_innings,
         i.runs,
         i.wickets,
         i.legal_balls,
         i.batting_team,
         i.bowling_team
       FROM matches m
       JOIN innings i
         ON i.match_id = m.id
        AND i.innings_no = m.current_innings
       WHERE m.id = $1
       FOR UPDATE OF m, i`,
      [matchId]
    );

    if (!result.rows.length || result.rows[0].status !== "live") {
      await client.query("COMMIT");
      transactionOpen = false;
      return null;
    }

    const innings = result.rows[0];
    const inningsNo = Number(innings.current_innings);
    const currentRuns = Number(innings.runs);
    const currentWickets = Number(innings.wickets);
    const legalBalls = Number(innings.legal_balls);

    if (
      currentWickets >= MAX_WICKETS ||
      legalBalls >= MAX_OVERS * 6
    ) {
      if (inningsNo === 1) {
        await startSecondInnings(client, matchId, innings);
      } else {
        const first = await client.query(
          `SELECT runs
           FROM innings
           WHERE match_id = $1 AND innings_no = 1`,
          [matchId]
        );

        await completeMatch(
          client,
          matchId,
          Number(first.rows[0]?.runs || 0),
          currentRuns
        );
      }

      await client.query("COMMIT");
      transactionOpen = false;
      return null;
    }

    const battingPlayers = await getPlayers(
      client,
      matchId,
      innings.batting_team
    );

    const bowlingPlayers = await getPlayers(
      client,
      matchId,
      innings.bowling_team
    );

    if (battingPlayers.length !== 11 || bowlingPlayers.length !== 11) {
      throw new Error(
        `Expected 11 players for both teams. Found ${battingPlayers.length} batting and ${bowlingPlayers.length} bowling players.`
      );
    }

    const delivery = generateDelivery();

    const isWicket =
      delivery.isLegal &&
      currentWickets < MAX_WICKETS &&
      Math.random() < 0.05;

    const totalRuns = delivery.batterRuns + delivery.extras;
    const nextRuns = currentRuns + totalRuns;
    const nextWickets = currentWickets + (isWicket ? 1 : 0);

    const nextLegalBalls =
      legalBalls + (delivery.isLegal ? 1 : 0);

    const overNumber = Math.floor(legalBalls / 6) + 1;
    const ballNumber = (legalBalls % 6) + 1;

    const sequenceResult = await client.query(
      `SELECT COALESCE(MAX(seq), 0) + 1 AS next_seq
       FROM balls WHERE match_id = $1`,
      [matchId]
    );

    const seq = Number(sequenceResult.rows[0].next_seq);

    const batter = await getCurrentStriker(
      client,
      matchId,
      inningsNo,
      battingPlayers,
      currentWickets,
      legalBalls
    );

    const bowler = getBowler(bowlingPlayers, overNumber);
    const commentary = createCommentary(delivery, isWicket);

    const ballResult = await client.query(
      `INSERT INTO balls (
         match_id, seq, innings_no, over_number, ball_number,
         batter, bowler, batter_runs, extras, extra_type,
         total_runs, is_legal, is_wicket, wicket_type, commentary
       )
       VALUES (
         $1, $2, $3, $4, $5,
         $6, $7, $8, $9, $10,
         $11, $12, $13, $14, $15
       )
       RETURNING *`,
      [
        matchId,
        seq,
        inningsNo,
        overNumber,
        ballNumber,
        batter,
        bowler,
        delivery.batterRuns,
        delivery.extras,
        delivery.extraType,
        totalRuns,
        delivery.isLegal,
        isWicket,
        isWicket ? "bowled" : null,
        commentary,
      ]
    );

    await client.query(
      `UPDATE innings
       SET runs = $1, wickets = $2, legal_balls = $3
       WHERE match_id = $4 AND innings_no = $5`,
      [nextRuns, nextWickets, nextLegalBalls, matchId, inningsNo]
    );

    await client.query(
      "UPDATE matches SET current_over = $1 WHERE id = $2",
      [Math.floor(nextLegalBalls / 6), matchId]
    );

    let firstInningsRuns = null;
    let targetReached = false;

    if (inningsNo === 2) {
      const first = await client.query(
        `SELECT runs
         FROM innings
         WHERE match_id = $1 AND innings_no = 1`,
        [matchId]
      );

      firstInningsRuns = Number(first.rows[0]?.runs || 0);
      targetReached = nextRuns > firstInningsRuns;
    }

    const overEnded =
      delivery.isLegal &&
      nextLegalBalls > 0 &&
      nextLegalBalls % 6 === 0;

    const inningsEnded =
      nextLegalBalls >= MAX_OVERS * 6 ||
      nextWickets >= MAX_WICKETS ||
      targetReached;

    if (overEnded || inningsEnded) {
      await evaluatePredictions(
        client,
        matchId,
        inningsNo,
        overNumber
      );
    }

    if (inningsEnded) {
      if (inningsNo === 1) {
        await startSecondInnings(client, matchId, innings);
      } else {
        await completeMatch(
          client,
          matchId,
          firstInningsRuns ?? 0,
          nextRuns
        );
      }
    }

    await client.query("COMMIT");
    transactionOpen = false;

    broadcastBall({
      ...ballResult.rows[0],
      seq,
      score: {
        runs: nextRuns,
        wickets: nextWickets,
        legal_balls: nextLegalBalls,
      },
    });

    console.log(
      `[${matchId}] Innings ${inningsNo}, ${overNumber}.${ballNumber}: ${commentary}`
    );

    return ballResult.rows[0];
  } catch (error) {
    if (transactionOpen) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Rollback error:", rollbackError);
      }
    }

    console.error(`[${matchId}] Simulation error:`, error);
    return null;
  } finally {
    client.release();
  }
}

async function getLiveMatchIds() {
  const result = await pool.query(
    `SELECT m.id
     FROM matches m
     WHERE m.status = 'live'
       AND EXISTS (
         SELECT 1
         FROM innings i
         WHERE i.match_id = m.id
           AND i.innings_no = m.current_innings
       )`
  );

  return result.rows.map((row) => row.id);
}

export function startDemoSimulator() {
  if (simulatorStarted) return;

  simulatorStarted = true;
  console.log("Krikbuzz multi-match simulator started.");

  const run = async () => {
    if (simulatorRunning) return;

    simulatorRunning = true;

    try {
      const matchIds = await getLiveMatchIds();

      await Promise.all(
        matchIds.map((matchId) => simulateBall(matchId))
      );
    } catch (error) {
      console.error("Simulator loop error:", error);
    } finally {
      simulatorRunning = false;
      setTimeout(run, INTERVAL_MS);
    }
  };

  run();
}
