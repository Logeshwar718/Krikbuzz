
import pool from "../config/database.js";
import { broadcastBall } from "./websocket.js";

const MATCH_ID = "demo";
const INTERVAL_MS = 3000;
const MAX_OVERS = 20;
const MAX_WICKETS = 10;

let simulatorStarted = false;

// Generate random runs.
function generateDelivery() {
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

    if (random < cumulative) {
      return outcome.runs;
    }
  }

  return 0;
}

// Convert over runs into prediction bucket.
function getPredictionBucket(runs) {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}

// Evaluate predictions for a completed over.
async function evaluatePredictions(client, inningsNo, overNumber) {
  const overRunsResult = await client.query(
    `SELECT COALESCE(SUM(total_runs), 0) AS over_runs
     FROM balls
     WHERE match_id = $1
       AND innings_no = $2
       AND over_number = $3`,
    [MATCH_ID, inningsNo, overNumber]
  );

  const overRuns = Number(overRunsResult.rows[0].over_runs);
  const actualBucket = getPredictionBucket(overRuns);

  const scoringResult = await client.query(
    `UPDATE predictions
     SET points = CASE
       WHEN bucket = $1 THEN 10
       ELSE 0
     END
     WHERE match_id = $2
       AND innings_no = $3
       AND over_number = $4
     RETURNING user_id, bucket, points`,
    [actualBucket, MATCH_ID, inningsNo, overNumber]
  );

  console.log(
    `Innings ${inningsNo}, over ${overNumber} evaluated: ${overRuns} runs, bucket ${actualBucket}.`
  );

  console.log(
    `Predictions evaluated: ${scoringResult.rowCount}`
  );
}

// Start the second innings automatically.
async function startSecondInnings(client, firstInnings) {
  const secondInningsNo = 2;

  const existingResult = await client.query(
    `SELECT innings_no
     FROM innings
     WHERE match_id = $1
       AND innings_no = $2`,
    [MATCH_ID, secondInningsNo]
  );

  if (existingResult.rows.length === 0) {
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
      VALUES ($1, $2, $3, $4, 0, 0, 0)`,
      [
        MATCH_ID,
        secondInningsNo,
        firstInnings.bowling_team,
        firstInnings.batting_team,
      ]
    );
  }

  await client.query(
    `UPDATE matches
     SET current_innings = 2,
         current_over = 0
     WHERE id = $1`,
    [MATCH_ID]
  );

  console.log(
    `First innings completed. Second innings started: ${firstInnings.bowling_team} batting.`
  );
}

// Complete the match after the second innings.
async function completeMatch(client, firstRuns, secondRuns) {
  let result;

  if (secondRuns > firstRuns) {
    const wicketsRemaining = MAX_WICKETS;

    result = `Second innings team won by runs chase.`;
  } else if (secondRuns < firstRuns) {
    result = `First innings team won by ${firstRuns - secondRuns} runs.`;
  } else {
    result = "Match tied.";
  }

  await client.query(
    `UPDATE matches
     SET status = 'completed'
     WHERE id = $1`,
    [MATCH_ID]
  );

  console.log(`Match completed. ${result}`);
}

// Simulate one delivery.
export async function simulateBall() {
  const client = await pool.connect();
  let transactionOpen = false;

  try {
    await client.query("BEGIN");
    transactionOpen = true;

    // Lock the match and current innings.
    const result = await client.query(
      `SELECT
         m.id,
         m.status,
         m.current_innings,
         m.team1,
         m.team2,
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
      [MATCH_ID]
    );

    if (
      !result.rows.length ||
      result.rows[0].status !== "live"
    ) {
      await client.query("COMMIT");
      transactionOpen = false;
      return null;
    }

    const innings = result.rows[0];

    const inningsNo = Number(innings.current_innings);
    const currentRuns = Number(innings.runs);
    const currentWickets = Number(innings.wickets);
    const legalBalls = Number(innings.legal_balls);

    // Handle an innings that has already reached its limit.
    const inningsFinished =
      currentWickets >= MAX_WICKETS ||
      legalBalls >= MAX_OVERS * 6;

    if (inningsFinished) {
      if (inningsNo === 1) {
        await startSecondInnings(client, innings);
      } else {
        const firstResult = await client.query(
          `SELECT runs
           FROM innings
           WHERE match_id = $1
             AND innings_no = 1`,
          [MATCH_ID]
        );

        const firstRuns = Number(firstResult.rows[0]?.runs || 0);

        await completeMatch(client, firstRuns, currentRuns);
      }

      await client.query("COMMIT");
      transactionOpen = false;
      return null;
    }

    // Generate delivery.
    const runs = generateDelivery();

    const isWicket =
      currentWickets < MAX_WICKETS &&
      Math.random() < 0.05;

    const nextLegalBalls = legalBalls + 1;
    const nextWickets = currentWickets + (isWicket ? 1 : 0);
    const totalRuns = isWicket ? 0 : runs;
    const nextRuns = currentRuns + totalRuns;

    const overNumber = Math.floor(legalBalls / 6) + 1;
    const ballNumber = (legalBalls % 6) + 1;

    // Generate sequence number for the match.
    const sequenceResult = await client.query(
      `SELECT COALESCE(MAX(seq), 0) + 1 AS next_seq
       FROM balls
       WHERE match_id = $1`,
      [MATCH_ID]
    );

    const seq = Number(sequenceResult.rows[0].next_seq);

    const wicketType = isWicket ? "bowled" : null;

    // Generate commentary.
    let commentary;

    if (isWicket) {
      commentary = "OUT! The batter has lost their wicket!";
    } else if (runs === 4) {
      commentary = "FOUR! Beautiful boundary!";
    } else if (runs === 6) {
      commentary = "SIX! That's gone all the way!";
    } else if (runs === 0) {
      commentary = "Dot ball. Good delivery!";
    } else {
      commentary = `${runs} run${runs > 1 ? "s" : ""} taken.`;
    }

    // Insert ball.
    const ballResult = await client.query(
      `INSERT INTO balls (
        match_id,
        seq,
        innings_no,
        over_number,
        ball_number,
        batter,
        bowler,
        batter_runs,
        extras,
        total_runs,
        is_legal,
        is_wicket,
        wicket_type,
        commentary
      )
      VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, 0, $9,
        TRUE, $10, $11, $12
      )
      RETURNING *`,
      [
        MATCH_ID,
        seq,
        inningsNo,
        overNumber,
        ballNumber,
        "Demo Batter",
        "Demo Bowler",
        totalRuns,
        totalRuns,
        isWicket,
        wicketType,
        commentary,
      ]
    );

    // Update innings score.
    await client.query(
      `UPDATE innings
       SET runs = $1,
           wickets = $2,
           legal_balls = $3
       WHERE match_id = $4
         AND innings_no = $5`,
      [
        nextRuns,
        nextWickets,
        nextLegalBalls,
        MATCH_ID,
        inningsNo,
      ]
    );

    // Update current over.
    await client.query(
      `UPDATE matches
       SET current_over = $1
       WHERE id = $2`,
      [
        Math.floor(nextLegalBalls / 6),
        MATCH_ID,
      ]
    );

    // Check whether the innings has finished.
    const reachedOverLimit =
      nextLegalBalls >= MAX_OVERS * 6;

    const reachedWicketLimit =
      nextWickets >= MAX_WICKETS;

    let targetReached = false;
    let firstInningsRuns = null;

    // Check the target during the second innings.
    if (inningsNo === 2) {
      const firstResult = await client.query(
        `SELECT runs
         FROM innings
         WHERE match_id = $1
           AND innings_no = 1`,
        [MATCH_ID]
      );

      firstInningsRuns = Number(firstResult.rows[0]?.runs || 0);

      targetReached = nextRuns > firstInningsRuns;
    }

    const inningsEnded =
      reachedOverLimit ||
      reachedWicketLimit ||
      targetReached;

    // Evaluate predictions after a completed over or innings.
    if (ballNumber === 6 || inningsEnded) {
      await evaluatePredictions(
        client,
        inningsNo,
        overNumber
      );
    }

    // Start second innings or finish match.
    if (inningsEnded) {
      if (inningsNo === 1) {
        await startSecondInnings(client, innings);
      } else {
        if (firstInningsRuns === null) {
          const firstResult = await client.query(
            `SELECT runs
             FROM innings
             WHERE match_id = $1
               AND innings_no = 1`,
            [MATCH_ID]
          );

          firstInningsRuns = Number(
            firstResult.rows[0]?.runs || 0
          );
        }

        await completeMatch(
          client,
          firstInningsRuns,
          nextRuns
        );
      }
    }

    // Commit database changes.
    await client.query("COMMIT");
    transactionOpen = false;

    // Broadcast the updated score.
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
      `Innings ${inningsNo} | Ball ${seq}: ${totalRuns} runs | ${commentary}`
    );

    return ballResult.rows[0];

  } catch (error) {
    if (transactionOpen) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error(
          "Transaction rollback error:",
          rollbackError
        );
      }
    }

    console.error("Ball simulation error:", error);

    return null;

  } finally {
    client.release();
  }
}

// Start automatic simulator.
export function startDemoSimulator() {
  if (simulatorStarted) return;

  simulatorStarted = true;

  console.log("Demo match simulator started.");

  const run = async () => {
    await simulateBall();

    setTimeout(run, INTERVAL_MS);
  };

  run();
}
