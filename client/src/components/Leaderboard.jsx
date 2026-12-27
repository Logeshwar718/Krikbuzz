
import { useCallback, useEffect, useState } from "react";
import { Trophy, Medal, RefreshCw, Users } from "lucide-react";
import api from "../services/api.js";

export default function Leaderboard({ matchId = "demo" }) {
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const fetchLeaderboard = useCallback(
    async (isInitial = false, signal) => {
      try {
        if (isInitial) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }

        const response = await api.get(
          `/api/matches/${matchId}/leaderboard`,
          { signal }
        );

        const data =
          response.data.leaderboard ||
          response.data.players ||
          [];

        const sortedPlayers = [...data].sort((a, b) => {
          const pointsA = Number(
            a.points ?? a.total_points ?? 0
          );

          const pointsB = Number(
            b.points ?? b.total_points ?? 0
          );

          if (pointsB !== pointsA) {
            return pointsB - pointsA;
          }

          return String(
            a.name || a.user_name || ""
          ).localeCompare(
            String(b.name || b.user_name || "")
          );
        });

        setPlayers(sortedPlayers);
        setLastUpdated(new Date());
        setError("");
      } catch (err) {
        if (
          err.code === "ERR_CANCELED" ||
          err.name === "CanceledError"
        ) {
          return;
        }

        setError(
          err.response?.data?.message ||
            "Unable to load leaderboard."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [matchId]
  );

  useEffect(() => {
    const controller = new AbortController();

    fetchLeaderboard(true, controller.signal);

    const interval = setInterval(() => {
      fetchLeaderboard(false);
    }, 10000);

    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [fetchLeaderboard]);

  function getRank(playersList, index) {
    if (index === 0) return 1;

    const currentPoints = Number(
      playersList[index].points ??
        playersList[index].total_points ??
        0
    );

    const previousPoints = Number(
      playersList[index - 1].points ??
        playersList[index - 1].total_points ??
        0
    );

    return currentPoints === previousPoints
      ? getRank(playersList, index - 1)
      : index + 1;
  }

  function rankIcon(rank) {
    if (rank === 1) {
      return <Trophy className="h-5 w-5 text-yellow-400" />;
    }

    if (rank === 2) {
      return <Medal className="h-5 w-5 text-slate-300" />;
    }

    if (rank === 3) {
      return <Medal className="h-5 w-5 text-amber-600" />;
    }

    return (
      <span className="text-sm font-semibold text-slate-400">
        #{rank}
      </span>
    );
  }

  function formatPoints(value) {
    return Number(value || 0).toLocaleString();
  }

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">

      {/* Header */}
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">
            Prediction Leaderboard
          </h2>

          <p className="mt-1 text-sm text-slate-400">
            Top performers in this match
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchLeaderboard(false)}
          disabled={refreshing}
          title="Refresh leaderboard"
          aria-label="Refresh leaderboard"
          className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-green-500 hover:text-green-400 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${
              refreshing ? "animate-spin" : ""
            }`}
          />
          Refresh
        </button>
      </div>

      {/* Stats */}
      {!loading && !error && players.length > 0 && (
        <div className="mb-5 flex items-center justify-between rounded-xl border border-green-500/20 bg-green-500/5 p-4">
          <div className="flex items-center gap-2">
            <Users size={19} className="text-green-400" />

            <span className="text-sm text-slate-300">
              Participants
            </span>
          </div>

          <span className="text-lg font-bold text-white">
            {players.length}
          </span>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400">
          <RefreshCw className="h-4 w-4 animate-spin" />
          Loading leaderboard...
        </div>
      )}

      {/* Error */}
      {error && (
        <div
          role="alert"
          className="rounded-lg bg-red-500/10 p-3 text-sm text-red-400"
        >
          {error}

          <button
            type="button"
            onClick={() => fetchLeaderboard(true)}
            className="ml-2 font-bold underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && players.length === 0 && (
        <div className="rounded-xl bg-slate-800/60 p-6 text-center">
          <Trophy className="mx-auto mb-3 h-8 w-8 text-slate-500" />

          <p className="font-semibold text-white">
            No predictions yet
          </p>

          <p className="mt-1 text-sm text-slate-400">
            Be the first to make a prediction and enter the leaderboard!
          </p>
        </div>
      )}

      {/* Leaderboard table */}
      {!loading && !error && players.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase text-slate-500">
                <th className="px-3 py-3">Rank</th>
                <th className="px-3 py-3">Player</th>
                <th className="px-3 py-3 text-center">
                  Predictions
                </th>
                <th className="px-3 py-3 text-right">
                  Points
                </th>
              </tr>
            </thead>

            <tbody>
              {players.map((player, index) => {
                const rank = getRank(players, index);

                const name =
                  player.name ||
                  player.user_name ||
                  "Player";

                const points =
                  player.points ??
                  player.total_points ??
                  0;

                return (
                  <tr
                    key={player.user_id || index}
                    className={`border-b border-slate-800/70 transition hover:bg-slate-800/50 ${
                      rank === 1 ? "bg-yellow-500/5" : ""
                    }`}
                  >
                    <td className="px-3 py-4">
                      {rankIcon(rank)}
                    </td>

                    <td className="px-3 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-700 text-sm font-bold text-white">
                          {name.charAt(0).toUpperCase()}
                        </div>

                        <span className="font-semibold text-white">
                          {name}
                        </span>
                      </div>
                    </td>

                    <td className="px-3 py-4 text-center text-sm text-slate-400">
                      {formatPoints(player.predictions)}
                    </td>

                    <td className="px-3 py-4 text-right">
                      <span className="font-bold text-green-400">
                        {formatPoints(points)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-4">
        <p className="text-xs text-slate-500">
          Automatically refreshes every 10 seconds.
        </p>

        {lastUpdated && (
          <p className="text-xs text-slate-500">
            Updated: {lastUpdated.toLocaleTimeString()}
          </p>
        )}
      </div>
    </section>
  );
}
