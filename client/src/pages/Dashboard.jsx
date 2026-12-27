
import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  LogOut,
  RefreshCw,
  Trophy,
  Radio,
} from "lucide-react";

import { useAuth } from "../context/AuthContext.jsx";
import api from "../services/api.js";

import ChatBox from "../components/ChatBox.jsx";
import Leaderboard from "../components/Leaderboard.jsx";
import PredictionPanel from "../components/PredictionPanel.jsx";

const WS_URL = "ws://localhost:5000/ws";
const MATCH_ID = "demo";

function formatOvers(legalBalls) {
  const balls = Number(legalBalls || 0);
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

function InningsScorecard({ innings }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="font-bold text-white">
          {innings.batting_team}
        </h3>

        <span className="text-xs text-slate-400">
          Innings {innings.innings_no}
        </span>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="text-3xl font-black text-white">
          {innings.runs}/{innings.wickets}
        </div>

        <div className="text-right text-sm text-slate-400">
          Overs: {formatOvers(innings.legal_balls)}
        </div>
      </div>

      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full rounded-full bg-green-400"
          style={{
            width: `${Math.min(
              100,
              (Number(innings.legal_balls) / 120) * 100
            )}%`,
          }}
        />
      </div>
    </div>
  );
}

function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [latestBall, setLatestBall] = useState(null);
  const [recentBalls, setRecentBalls] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState("connecting");

  const fetchMatches = useCallback(async () => {
    try {
      setError("");

      const response = await api.get("/api/matches");
      const matchList = response.data.matches || [];

      setMatches(matchList);

      const ballsResponse = await api.get(
        `/api/matches/${MATCH_ID}/balls/recent`
      );

      const balls = ballsResponse.data.balls || [];

      setRecentBalls(balls);

      if (balls.length > 0) {
        const latest = balls[balls.length - 1];

        setLatestBall(latest);

        const latestSeq = Number(latest.seq);
        const storedSeq = Number(
          localStorage.getItem(`krikbuzz_last_seq_${MATCH_ID}`) || 0
        );

        localStorage.setItem(
          `krikbuzz_last_seq_${MATCH_ID}`,
          String(Math.max(latestSeq, storedSeq))
        );
      }
    } catch (err) {
      console.error("Failed to fetch dashboard data:", err);
      setError("Unable to load matches. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMatches();
  }, [fetchMatches]);

  // Authenticated WebSocket connection.
  useEffect(() => {
    let socket;
    let reconnectTimer;
    let retryDelay = 1000;
    let isMounted = true;

    const connect = () => {
      if (!isMounted) return;

      const token = localStorage.getItem("krikbuzz_token");

      if (!token) {
        setConnectionStatus("disconnected");
        return;
      }

      const lastSeq = Number(
        localStorage.getItem(`krikbuzz_last_seq_${MATCH_ID}`) || 0
      );

      socket = new WebSocket(
        `${WS_URL}?matchId=${encodeURIComponent(MATCH_ID)}` +
        `&since=${lastSeq}` +
        `&token=${encodeURIComponent(token)}`
      );

      socket.onopen = () => {
        if (!isMounted) return;

        setConnectionStatus("connected");
        retryDelay = 1000;
      };

      socket.onmessage = (event) => {
        try {
          const ball = JSON.parse(event.data);

          if (ball.type !== "ball") return;

          const seq = Number(ball.seq);

          if (!Number.isSafeInteger(seq) || seq <= 0) return;

          const previousSeq = Number(
            localStorage.getItem(`krikbuzz_last_seq_${MATCH_ID}`) || 0
          );

          if (seq <= previousSeq) return;

          localStorage.setItem(
            `krikbuzz_last_seq_${MATCH_ID}`,
            String(seq)
          );

          setLatestBall(ball);

          setRecentBalls((currentBalls) => {
            const updatedBalls = [
              ...currentBalls.filter(
                (item) => Number(item.seq) !== seq
              ),
              ball,
            ];

            return updatedBalls
              .sort((a, b) => Number(a.seq) - Number(b.seq))
              .slice(-6);
          });

          if (ball.score) {
            setMatches((currentMatches) =>
              currentMatches.map((match) => {
                if (String(match.id) !== MATCH_ID) return match;

                const ballInningsNo = Number(ball.innings_no);

                const updatedInnings = (match.innings || []).map(
                  (innings) =>
                    Number(innings.innings_no) === ballInningsNo
                      ? {
                          ...innings,
                          runs: Number(ball.score.runs),
                          wickets: Number(ball.score.wickets),
                          legal_balls: Number(ball.score.legal_balls),
                          overs: formatOvers(ball.score.legal_balls),
                        }
                      : innings
                );

                return {
                  ...match,
                  current_innings: ballInningsNo,
                  runs: Number(ball.score.runs),
                  wickets: Number(ball.score.wickets),
                  legal_balls: Number(ball.score.legal_balls),
                  innings: updatedInnings,
                };
              })
            );

            // Refresh the complete match data periodically and when
            // an innings boundary is detected.
            if (
              Number(ball.score.legal_balls) === 1 ||
              Number(ball.score.legal_balls) % 6 === 0
            ) {
              fetchMatches();
            }
          }
        } catch (err) {
          console.error("WebSocket message error:", err);
        }
      };

      socket.onclose = (event) => {
        if (!isMounted) return;

        setConnectionStatus(
          event.code === 1008 ? "disconnected" : "reconnecting"
        );

        if (event.code === 1008) {
          console.error("WebSocket authentication failed.");
          return;
        }

        reconnectTimer = setTimeout(() => {
          connect();
          retryDelay = Math.min(retryDelay * 2, 10000);
        }, retryDelay);
      };

      socket.onerror = (err) => {
        console.error("WebSocket error:", err);
        socket.close();
      };
    };

    connect();

    return () => {
      isMounted = false;
      clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [fetchMatches]);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const demoMatch = matches.find(
    (match) => String(match.id) === MATCH_ID
  );

  return (
    <div className="min-h-screen bg-[#050817] text-white">
      <nav className="flex items-center justify-between border-b border-slate-800 px-6 py-5 md:px-12">
        <div className="flex items-center gap-2">
          <Activity className="text-green-400" size={28} />

          <h1 className="text-xl font-bold tracking-wide">
            KRIKBUZZ <span className="text-green-400">LIVE</span>
          </h1>
        </div>

        <div className="flex items-center gap-4">
          <span className="hidden text-sm text-slate-300 sm:block">
            Welcome, {user?.name}
          </span>

          <button
            onClick={handleLogout}
            className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm hover:bg-slate-800"
          >
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </nav>

      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold">Match Centre</h2>

            <p className="mt-2 text-slate-400">
              Follow every ball. Experience every moment.
            </p>

            <div className="mt-3 flex items-center gap-2 text-sm">
              <span
                className={`h-2 w-2 rounded-full ${
                  connectionStatus === "connected"
                    ? "bg-green-400"
                    : connectionStatus === "reconnecting"
                      ? "bg-yellow-400"
                      : "bg-red-400"
                }`}
              />

              <span className="text-slate-400">
                {connectionStatus === "connected"
                  ? "Live connection"
                  : connectionStatus === "reconnecting"
                    ? "Reconnecting..."
                    : connectionStatus === "disconnected"
                      ? "Disconnected"
                      : "Connecting..."}
              </span>
            </div>
          </div>

          <button
            onClick={() => {
              setLoading(true);
              fetchMatches();
            }}
            className="flex items-center gap-2 rounded-lg bg-green-500 px-4 py-2 font-semibold text-black hover:bg-green-400"
          >
            <RefreshCw size={17} />
            Refresh
          </button>
        </div>

        {loading && (
          <p className="py-10 text-center text-slate-400">
            Loading matches...
          </p>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-red-300">
            {error}

            <button
              onClick={() => {
                setLoading(true);
                fetchMatches();
              }}
              className="ml-3 underline"
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !error && matches.length === 0 && (
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-10 text-center">
            <Trophy className="mx-auto mb-4 text-slate-500" size={40} />

            <h3 className="text-xl font-semibold">
              No matches available
            </h3>

            <p className="mt-2 text-slate-400">
              Check back when a match is available.
            </p>
          </div>
        )}

        {!loading && !error && (
          <div className="grid gap-6 md:grid-cols-2">
            {matches.map((match) => (
              <div
                key={match.id}
                className="rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl"
              >
                <div className="mb-6 flex items-center justify-between">
                  <span className="text-sm text-slate-400">
                    {match.venue || "Cricket Stadium"}
                  </span>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      match.status === "live"
                        ? "bg-green-500/15 text-green-400"
                        : "bg-slate-700 text-slate-300"
                    }`}
                  >
                    {match.status?.toUpperCase()}
                  </span>
                </div>

                <div className="grid grid-cols-3 items-center text-center">
                  <div>
                    <div className="mb-2 text-2xl font-black">
                      {match.team1}
                    </div>
                    <p className="text-xs text-slate-400">Team 1</p>
                  </div>

                  <div className="text-sm font-bold text-slate-500">
                    VS
                  </div>

                  <div>
                    <div className="mb-2 text-2xl font-black">
                      {match.team2}
                    </div>
                    <p className="text-xs text-slate-400">Team 2</p>
                  </div>
                </div>

                <div className="my-6 border-t border-slate-800" />

                <div className="text-center">
                  <p className="mb-2 text-xs uppercase tracking-widest text-slate-400">
                    Current Innings
                  </p>

                  <div className="text-4xl font-black">
                    {match.runs ?? 0}-{match.wickets ?? 0}
                  </div>

                  <p className="mt-2 text-sm text-slate-400">
                    Overs: {formatOvers(match.legal_balls)}
                  </p>
                </div>

                {latestBall &&
                  String(latestBall.match_id) === String(match.id) && (
                    <div className="mt-5 rounded-lg border border-green-500/20 bg-green-500/10 p-3">
                      <div className="mb-1 flex items-center gap-2">
                        <Radio size={14} className="text-green-400" />

                        <p className="text-xs font-semibold uppercase tracking-wider text-green-400">
                          Latest delivery · Ball {latestBall.seq}
                        </p>
                      </div>

                      <p className="text-sm text-white">
                        {latestBall.commentary}
                      </p>
                    </div>
                  )}

                <div className="mt-6">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-lg font-bold">
                      Ball-by-Ball Commentary
                    </h3>

                    <span className="text-xs text-slate-400">
                      Latest 6 deliveries
                    </span>
                  </div>

                  {recentBalls.length === 0 ? (
                    <p className="rounded-lg bg-slate-800 p-4 text-center text-sm text-slate-400">
                      Waiting for deliveries...
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {[...recentBalls].reverse().map((ball) => (
                        <div
                          key={ball.seq}
                          className={`flex items-start gap-3 rounded-lg border p-3 ${
                            Number(ball.seq) === Number(latestBall?.seq)
                              ? "border-green-500/40 bg-green-500/10"
                              : "border-slate-800 bg-slate-800/50"
                          }`}
                        >
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                              ball.is_wicket
                                ? "bg-red-500 text-white"
                                : Number(ball.total_runs) === 4 ||
                                    Number(ball.total_runs) === 6
                                  ? "bg-green-500 text-black"
                                  : "bg-slate-700 text-white"
                            }`}
                          >
                            {ball.is_wicket ? "W" : ball.total_runs}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-white">
                                Innings {ball.innings_no} · Over{" "}
                                {ball.over_number}.{ball.ball_number}
                              </span>

                              <span className="text-xs text-slate-500">
                                Ball #{ball.seq}
                              </span>
                            </div>

                            <p className="mt-1 text-sm text-slate-300">
                              {ball.commentary}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-6 rounded-lg bg-slate-800/70 px-4 py-3 text-center text-sm text-slate-300">
                  Match ID: {match.id}
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && !error && demoMatch?.innings?.length > 0 && (
          <section className="mt-10">
            <div className="mb-5 flex items-center gap-2">
              <Trophy className="text-green-400" size={23} />
              <h2 className="text-2xl font-bold">Match Scorecard</h2>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {demoMatch.innings.map((innings) => (
                <InningsScorecard
                  key={innings.innings_no}
                  innings={innings}
                />
              ))}
            </div>

            {demoMatch.status === "completed" && demoMatch.result && (
              <div className="mt-5 rounded-2xl border border-green-500/30 bg-green-500/10 p-6 text-center">
                <Trophy
                  className="mx-auto mb-3 text-green-400"
                  size={35}
                />

                <p className="text-xs font-bold uppercase tracking-widest text-green-400">
                  Final Result
                </p>

                <h3 className="mt-2 text-2xl font-black text-white">
                  {demoMatch.result.winner || "Match tied"}
                </h3>

                <p className="mt-2 text-slate-300">
                  {demoMatch.result.message}
                </p>
              </div>
            )}
          </section>
        )}

        {!loading && !error && demoMatch && (
          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            <div className="space-y-6">
              <PredictionPanel
                matchId={MATCH_ID}
                innings={demoMatch.current_innings || 1}
                legalBalls={demoMatch.legal_balls || 0}
                matchStatus={demoMatch.status}
              />

              <Leaderboard matchId={MATCH_ID} />
            </div>

            <ChatBox matchId={MATCH_ID} />
          </div>
        )}
      </main>
    </div>
  );
}

export default Dashboard;
