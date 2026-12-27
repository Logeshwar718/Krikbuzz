
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Activity,
  ArrowLeft,
  RefreshCw,
  Trophy,
  Radio,
  Users,
  ChevronDown,
  ChevronUp,
  MapPin,
  CircleDot,
} from "lucide-react";

import api from "../services/api.js";
import { useAuth } from "../context/AuthContext.jsx";
import ChatBox from "../components/ChatBox.jsx";
import Leaderboard from "../components/Leaderboard.jsx";
import PredictionPanel from "../components/PredictionPanel.jsx";

const WS_URL = "ws://localhost:5000/ws";
const COMMENTARY_LIMIT = 6;

function formatOvers(value) {
  const balls = Number(value || 0);
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

function PlayerAvatar({ player, size = "h-11 w-11" }) {
  const seed = player.avatar_seed || player.player_number || 1;

  const avatarUrl =
    `https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(
      `${player.team_name}-${seed}`
    )}`;

  return (
    <img
      src={avatarUrl}
      alt={player.player_name}
      className={`${size} rounded-full border border-slate-700 bg-slate-800 object-cover`}
      loading="lazy"
      onError={(event) => {
        event.currentTarget.style.display = "none";
      }}
    />
  );
}

function PlayingXI({ teamName, players, accent }) {
  const teamPlayers = [...(players || [])].sort(
    (a, b) => Number(a.player_number) - Number(b.player_number)
  );

  return (
    <section className="rounded-2xl border border-slate-800 bg-[#101a2c] p-4 md:p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Users className={accent} size={20} />

          <div>
            <h3 className="font-black text-white">{teamName}</h3>
            <p className="text-xs text-slate-500">
              Playing XI · {teamPlayers.length} players
            </p>
          </div>
        </div>

        <span className="rounded-full bg-slate-800 px-2 py-1 text-xs text-slate-400">
          XI
        </span>
      </div>

      {teamPlayers.length === 0 ? (
        <p className="rounded-lg bg-slate-900 p-4 text-center text-sm text-slate-500">
          Playing XI is not available.
        </p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {teamPlayers.map((player) => (
            <div
              key={player.id || player.player_number}
              className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-800 bg-[#0b1424] p-3"
            >
              <PlayerAvatar player={player} />

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-white">
                  {player.player_name}
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  {player.role || "Player"}
                </p>
              </div>

              <span className="text-xs font-bold text-slate-600">
                {String(player.player_number).padStart(2, "0")}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function InningsSummary({ innings, active }) {
  return (
    <div
      className={`rounded-xl border p-4 ${
        active
          ? "border-green-500/30 bg-green-500/5"
          : "border-slate-800 bg-[#111a2b]"
      }`}
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Innings {innings.innings_no}
          </p>

          <h3 className="mt-1 font-bold text-white">
            {innings.batting_team}
          </h3>
        </div>

        {active && (
          <span className="rounded-full bg-green-500/10 px-2 py-1 text-[10px] font-bold text-green-400">
            BATTING
          </span>
        )}
      </div>

      <div className="mt-4 flex items-end justify-between">
        <p className="text-3xl font-black text-white">
          {innings.runs}/{innings.wickets}
        </p>

        <p className="text-sm text-slate-400">
          {innings.overs || formatOvers(innings.legal_balls)} overs
        </p>
      </div>
    </div>
  );
}

function BattingTable({ players }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[600px] text-left text-sm">
        <thead className="bg-[#0b1424] text-xs uppercase text-slate-500">
          <tr>
            <th className="px-3 py-3">Batter</th>
            <th className="px-3 py-3">Dismissal</th>
            <th className="px-3 py-3 text-right">R</th>
            <th className="px-3 py-3 text-right">B</th>
            <th className="px-3 py-3 text-right">4s</th>
            <th className="px-3 py-3 text-right">6s</th>
            <th className="px-3 py-3 text-right">SR</th>
          </tr>
        </thead>

        <tbody>
          {(players || []).map((player) => (
            <tr
              key={player.id || player.player_number}
              className="border-t border-slate-800"
            >
              <td className="px-3 py-3 font-semibold text-white">
                {player.player_name}
              </td>

              <td className="px-3 py-3 text-xs text-slate-400">
                {player.dismissal === "did not bat"
                  ? "Did not bat"
                  : player.dismissal === "not out"
                    ? "Not out"
                    : player.dismissal}
              </td>

              <td className="px-3 py-3 text-right font-bold text-white">
                {player.runs}
              </td>

              <td className="px-3 py-3 text-right text-slate-300">
                {player.balls}
              </td>

              <td className="px-3 py-3 text-right text-slate-300">
                {player.fours}
              </td>

              <td className="px-3 py-3 text-right text-slate-300">
                {player.sixes}
              </td>

              <td className="px-3 py-3 text-right text-slate-300">
                {Number(player.strike_rate || 0).toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BowlingTable({ players }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[530px] text-left text-sm">
        <thead className="bg-[#0b1424] text-xs uppercase text-slate-500">
          <tr>
            <th className="px-3 py-3">Bowler</th>
            <th className="px-3 py-3 text-right">O</th>
            <th className="px-3 py-3 text-right">M</th>
            <th className="px-3 py-3 text-right">R</th>
            <th className="px-3 py-3 text-right">W</th>
            <th className="px-3 py-3 text-right">Econ</th>
          </tr>
        </thead>

        <tbody>
          {(players || []).map((player) => (
            <tr
              key={player.id || player.player_number}
              className="border-t border-slate-800"
            >
              <td className="px-3 py-3 font-semibold text-white">
                {player.player_name}
              </td>

              <td className="px-3 py-3 text-right text-slate-300">
                {player.overs}
              </td>

              <td className="px-3 py-3 text-right text-slate-300">
                {player.maidens || 0}
              </td>

              <td className="px-3 py-3 text-right text-slate-300">
                {player.runs}
              </td>

              <td className="px-3 py-3 text-right font-bold text-green-400">
                {player.wickets}
              </td>

              <td className="px-3 py-3 text-right text-slate-300">
                {Number(player.economy || 0).toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ScorecardSection({ scorecard, expanded, onToggle }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-[#101a2c]">
      <button
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-slate-800/40 md:p-5"
      >
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Innings {scorecard.innings_no}
          </p>

          <h3 className="mt-1 font-black text-white">
            {scorecard.batting_team}
            <span className="ml-2 text-green-400">
              {scorecard.runs}/{scorecard.wickets}
            </span>
          </h3>

          <p className="mt-1 text-xs text-slate-500">
            {scorecard.overs} overs · Bowling: {scorecard.bowling_team}
          </p>
        </div>

        {expanded ? (
          <ChevronUp className="text-slate-400" />
        ) : (
          <ChevronDown className="text-slate-400" />
        )}
      </button>

      {expanded && (
        <div className="space-y-5 border-t border-slate-800 p-3 md:p-5">
          <div>
            <h4 className="mb-3 text-sm font-black text-green-400">
              BATTING
            </h4>

            <BattingTable players={scorecard.batting} />
          </div>

          <div>
            <h4 className="mb-3 text-sm font-black text-blue-300">
              BOWLING
            </h4>

            <BowlingTable players={scorecard.bowling} />
          </div>
        </div>
      )}
    </section>
  );
}

function Delivery({ ball, latest }) {
  const batterRuns = Number(ball.batter_runs || 0);

  let badge = "bg-slate-700 text-white";
  let label = String(ball.total_runs ?? 0);

  if (ball.is_wicket) {
    badge = "bg-red-500 text-white";
    label = "W";
  } else if (batterRuns === 4) {
    badge = "bg-green-400 text-slate-950";
    label = "4";
  } else if (batterRuns === 6) {
    badge = "bg-purple-500 text-white";
    label = "6";
  } else if (ball.extra_type) {
    badge = "bg-amber-500/20 text-amber-300";
    label = ball.extra_type;
  }

  return (
    <div
      className={`flex items-center gap-3 rounded-xl border p-3 ${
        latest
          ? "border-green-500/40 bg-green-500/10"
          : "border-slate-800 bg-[#111a2b]"
      }`}
    >
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-black ${badge}`}
      >
        {label}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-bold text-white">
            Over {ball.over_number}.{ball.ball_number}
          </p>

          {latest && (
            <span className="text-[10px] font-bold text-green-400">
              LATEST
            </span>
          )}
        </div>

        <p className="mt-1 text-sm leading-5 text-slate-300">
          {ball.commentary || "Delivery recorded."}
        </p>

        {ball.batter && (
          <p className="mt-1 text-[11px] text-slate-500">
            Batter: {ball.batter}
            {ball.bowler ? ` · Bowler: ${ball.bowler}` : ""}
          </p>
        )}
      </div>
    </div>
  );
}

export default function MatchCentre() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [connection, setConnection] = useState("connecting");
  const [expandedInnings, setExpandedInnings] = useState(1);

  const fetchMatch = useCallback(async () => {
    try {
      setError("");

      const [matchResponse, ballsResponse] = await Promise.all([
        api.get(`/api/matches/${encodeURIComponent(id)}`),
        api.get(`/api/matches/${encodeURIComponent(id)}/balls/recent`),
      ]);

      const data = matchResponse.data.match || matchResponse.data;

      setMatch(data);

      setBalls(
        [...(ballsResponse.data.balls || [])]
          .sort((a, b) => Number(a.seq) - Number(b.seq))
          .slice(-COMMENTARY_LIMIT)
      );
    } catch (err) {
      console.error("Match fetch error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to load match details."
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    fetchMatch();

    const interval = setInterval(fetchMatch, 15000);

    return () => clearInterval(interval);
  }, [fetchMatch]);

  useEffect(() => {
    let socket;
    let reconnectTimer;
    let retryDelay = 1000;
    let mounted = true;

    const connect = () => {
      if (!mounted) return;

      const token = localStorage.getItem("krikbuzz_token");

      if (!token) {
        setConnection("disconnected");
        return;
      }

      const storageKey = `krikbuzz_last_seq_${id}`;
      const lastSeq = Number(localStorage.getItem(storageKey) || 0);

      socket = new WebSocket(
        `${WS_URL}?matchId=${encodeURIComponent(id)}` +
          `&since=${lastSeq}` +
          `&token=${encodeURIComponent(token)}`
      );

      socket.onopen = () => {
        if (!mounted) return;

        setConnection("connected");
        retryDelay = 1000;
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);

          if (message.type !== "ball") return;

          const seq = Number(message.seq);

          if (!Number.isSafeInteger(seq) || seq <= 0) return;

          const previous = Number(
            localStorage.getItem(storageKey) || 0
          );

          if (seq <= previous) return;

          localStorage.setItem(storageKey, String(seq));

          setBalls((current) => {
            const updated = [
              ...current.filter(
                (item) => Number(item.seq) !== seq
              ),
              message,
            ];

            return updated
              .sort((a, b) => Number(a.seq) - Number(b.seq))
              .slice(-COMMENTARY_LIMIT);
          });

          if (message.score) {
            setMatch((current) => {
              if (!current) return current;

              const inningsNo = Number(message.innings_no);

              return {
                ...current,
                current_innings: inningsNo,
                innings: (current.innings || []).map((item) =>
                  Number(item.innings_no) === inningsNo
                    ? {
                        ...item,
                        runs: Number(message.score.runs),
                        wickets: Number(message.score.wickets),
                        legal_balls: Number(
                          message.score.legal_balls
                        ),
                        overs: formatOvers(
                          message.score.legal_balls
                        ),
                      }
                    : item
                ),
              };
            });

            if (
              Number(message.score.legal_balls) === 1 ||
              Number(message.score.legal_balls) % 6 === 0
            ) {
              fetchMatch();
            }
          }
        } catch (err) {
          console.error("WebSocket error:", err);
        }
      };

      socket.onclose = (event) => {
        if (!mounted) return;

        if (event.code === 1008) {
          setConnection("disconnected");
          return;
        }

        setConnection("reconnecting");

        reconnectTimer = setTimeout(() => {
          connect();
          retryDelay = Math.min(retryDelay * 2, 10000);
        }, retryDelay);
      };

      socket.onerror = () => socket?.close();
    };

    connect();

    return () => {
      mounted = false;
      clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [id, fetchMatch]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080e1b] text-slate-400">
        <RefreshCw className="mr-3 animate-spin" />
        Loading Match Centre...
      </div>
    );
  }

  if (error || !match) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#080e1b] px-5 text-center text-white">
        <Trophy size={40} className="mb-4 text-slate-600" />

        <h2 className="text-2xl font-black">Match unavailable</h2>

        <p className="mt-2 text-sm text-slate-400">
          {error || "Match not found."}
        </p>

        <button
          onClick={() => navigate("/dashboard")}
          className="mt-5 rounded-lg bg-green-500 px-5 py-2 font-bold text-black"
        >
          Back to matches
        </button>
      </div>
    );
  }

  const innings = match.innings || [];
  const scorecards = match.scorecards || [];
  const teamPlayers = match.teamPlayers || {};

  const currentInnings =
    innings.find(
      (item) =>
        Number(item.innings_no) === Number(match.current_innings)
    ) || innings[innings.length - 1];

  const currentOverNumber =
    Math.floor(Number(currentInnings?.legal_balls || 0) / 6) + 1;

  const currentOverStarted = balls.some(
    (ball) =>
      Number(ball.innings_no) === Number(match.current_innings) &&
      Number(ball.over_number) === currentOverNumber
  );

  const latestSix = [...balls]
    .sort((a, b) => Number(b.seq) - Number(a.seq))
    .slice(0, COMMENTARY_LIMIT);

  return (
    <div className="min-h-screen bg-[#080e1b] text-white">
      <nav className="sticky top-0 z-30 border-b border-slate-800 bg-[#080e1b]/95 px-4 py-3 backdrop-blur md:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link to="/dashboard" className="flex items-center gap-2">
            <Activity size={25} className="text-green-400" />

            <span className="font-black tracking-wide">
              KRIKBUZZ <span className="text-green-400">LIVE</span>
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-slate-400 sm:block">
              {user?.name}
            </span>

            <Link
              to="/dashboard"
              className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:border-green-500 hover:text-green-400"
            >
              <ArrowLeft size={15} />
              All matches
            </Link>
          </div>
        </div>
      </nav>

      <main className="mx-auto max-w-7xl px-4 py-6 md:px-8">
        {/* Match header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-green-400">
              Match Centre
            </p>

            <h1 className="mt-2 text-3xl font-black md:text-4xl">
              {match.team1}
              <span className="mx-3 text-slate-600">vs</span>
              {match.team2}
            </h1>

            <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <MapPin size={13} />
              {match.venue || "Venue not announced"}
              <span>·</span>
              Match ID: {match.id}
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-full border border-slate-800 bg-[#111a2b] px-3 py-2">
            <span
              className={`h-2 w-2 rounded-full ${
                connection === "connected"
                  ? "bg-green-400"
                  : connection === "reconnecting"
                    ? "animate-pulse bg-yellow-400"
                    : "bg-red-400"
              }`}
            />

            <span className="text-xs text-slate-300">
              {connection === "connected"
                ? "Live connection"
                : connection === "reconnecting"
                  ? "Reconnecting"
                  : "Disconnected"}
            </span>
          </div>
        </div>

        {/* Live score */}
        <section className="mb-6 overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-[#14243a] to-[#0c1526]">
          <div className="flex items-center justify-between border-b border-slate-700/60 px-5 py-4">
            <span className="rounded-full bg-green-500/15 px-3 py-1 text-[11px] font-black uppercase text-green-400">
              {match.status}
            </span>

            {match.status === "live" && (
              <span className="flex items-center gap-2 text-xs font-bold text-green-400">
                <Radio size={15} />
                LIVE SCORE
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 items-center gap-3 px-5 py-7 md:px-10">
            <div>
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-green-500/10 font-black text-green-400">
                {String(match.team1).slice(0, 2).toUpperCase()}
              </div>

              <h2 className="text-lg font-black md:text-2xl">
                {match.team1}
              </h2>
            </div>

            <div className="text-center">
              {currentInnings ? (
                <>
                  <p className="text-4xl font-black md:text-6xl">
                    {currentInnings.runs}/{currentInnings.wickets}
                  </p>

                  <p className="mt-2 text-sm text-slate-400">
                    {formatOvers(currentInnings.legal_balls)} overs
                  </p>

                  <p className="mt-2 text-[10px] font-bold uppercase tracking-widest text-green-400">
                    {currentInnings.batting_team} batting
                  </p>
                </>
              ) : (
                <p className="text-sm text-slate-400">
                  Match not started
                </p>
              )}
            </div>

            <div className="text-right">
              <div className="mb-3 ml-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/10 font-black text-blue-300">
                {String(match.team2).slice(0, 2).toUpperCase()}
              </div>

              <h2 className="text-lg font-black md:text-2xl">
                {match.team2}
              </h2>
            </div>
          </div>

          <div className="border-t border-slate-700/60 px-5 py-3 text-center text-xs text-slate-400">
            Toss: {match.toss_winner
              ? `${match.toss_winner} won and chose to ${match.toss_decision}`
              : "Information unavailable"}
          </div>

          {match.result && (
            <div className="border-t border-green-500/20 bg-green-500/10 p-4 text-center">
              <p className="text-xs font-bold uppercase text-green-400">
                Match result
              </p>
              <p className="mt-1 font-bold">{match.result.message}</p>
            </div>
          )}
        </section>

        {/* Innings summary */}
        <section className="mb-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-black">Match Score</h2>

            <button
              onClick={fetchMatch}
              className="flex items-center gap-2 text-xs text-slate-400 hover:text-green-400"
            >
              <RefreshCw size={13} />
              Refresh
            </button>
          </div>

          {innings.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {innings.map((item) => (
                <InningsSummary
                  key={item.innings_no}
                  innings={item}
                  active={
                    Number(item.innings_no) ===
                    Number(match.current_innings)
                  }
                />
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-slate-800 bg-[#101a2c] p-5 text-sm text-slate-500">
              No innings available yet.
            </p>
          )}
        </section>

        {/* Playing XI */}
        <section className="mb-7">
          <div className="mb-4">
            <h2 className="text-xl font-black">Playing XI</h2>
            <p className="mt-1 text-xs text-slate-500">
              Players representing both teams
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <PlayingXI
              teamName={match.team1}
              players={teamPlayers[match.team1]}
              accent="text-green-400"
            />

            <PlayingXI
              teamName={match.team2}
              players={teamPlayers[match.team2]}
              accent="text-blue-300"
            />
          </div>
        </section>

        {/* Detailed scorecards */}
        <section className="mb-7">
          <div className="mb-4">
            <h2 className="text-xl font-black">Detailed Scorecard</h2>
            <p className="mt-1 text-xs text-slate-500">
              Individual batting and bowling performance
            </p>
          </div>

          {scorecards.length ? (
            <div className="space-y-3">
              {scorecards.map((scorecard) => (
                <ScorecardSection
                  key={scorecard.innings_no}
                  scorecard={scorecard}
                  expanded={
                    expandedInnings === Number(scorecard.innings_no)
                  }
                  onToggle={() =>
                    setExpandedInnings((current) =>
                      current === Number(scorecard.innings_no)
                        ? null
                        : Number(scorecard.innings_no)
                    )
                  }
                />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-800 bg-[#101a2c] p-5 text-sm text-slate-500">
              Detailed scorecard will appear when the innings begins.
            </div>
          )}
        </section>

        {/* Latest six deliveries */}
        <section className="mb-7 rounded-2xl border border-slate-800 bg-[#101a2c] p-4 md:p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <CircleDot size={18} className="text-green-400" />
                <h2 className="text-lg font-black">
                  Ball-by-Ball Commentary
                </h2>
              </div>

              <p className="mt-1 text-xs text-slate-500">
                Showing the latest six deliveries
              </p>
            </div>

            <span className="rounded-full bg-green-500/10 px-3 py-1 text-[10px] font-bold text-green-400">
              LIVE
            </span>
          </div>

          {latestSix.length ? (
            <div className="space-y-2">
              {latestSix.map((ball, index) => (
                <Delivery
                  key={`${ball.seq}-${ball.innings_no}`}
                  ball={ball}
                  latest={index === 0}
                />
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-slate-700 p-7 text-center text-sm text-slate-500">
              Waiting for the first delivery...
            </p>
          )}
        </section>

        {/* Predictions, leaderboard and chat */}
        <section className="grid items-start gap-5 lg:grid-cols-2">
          <div className="space-y-5">
            {match.status === "live" && (
              <PredictionPanel
                matchId={id}
                innings={match.current_innings || 1}
                legalBalls={currentInnings?.legal_balls || 0}
                matchStatus={match.status}
                overStarted={currentOverStarted}
              />
            )}

            <Leaderboard matchId={id} />
          </div>

          <ChatBox matchId={id} />
        </section>
      </main>
    </div>
  );
}
