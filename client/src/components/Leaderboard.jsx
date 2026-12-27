
import { useEffect, useState } from "react";
import { Trophy, Medal, RefreshCw } from "lucide-react";
import api from "../services/api.js";

export default function Leaderboard({ matchId = "demo" }) {
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let active = true;

    async function fetchLeaderboard(isInitial = false) {
      try {
        if (!isInitial && active) {
          setRefreshing(true);
        }

        const response = await api.get(
          `/api/matches/${matchId}/leaderboard`
        );

        if (active) {
          setPlayers(
            response.data.leaderboard ||
            response.data.players ||
            []
          );

          setError("");
        }
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.message ||
            "Unable to load leaderboard."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }

    fetchLeaderboard(true);

    const interval = setInterval(() => {
      fetchLeaderboard(false);
    }, 10000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [matchId]);

  const rankIcon = (rank) => {
    if (rank === 1) return <Trophy className="h-5 w-5 text-yellow-400" />;
    if (rank === 2) return <Medal className="h-5 w-5 text-slate-300" />;
    if (rank === 3) return <Medal className="h-5 w-5 text-amber-600" />;

    return (
      <span className="text-sm font-semibold text-slate-400">
        #{rank}
      </span>
    );
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white">
            Prediction Leaderboard
          </h2>

          <p className="mt-1 text-sm text-slate-400">
            Top performers in this match
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
          />
          Live
        </div>
      </div>

      {loading && (
        <p className="py-6 text-center text-sm text-slate-400">
          Loading leaderboard...
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-500/10 p-3 text-sm text-red-400"
        >
          {error}
        </p>
      )}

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

      {!loading && !error && players.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase text-slate-500">
                <th className="px-3 py-3">Rank</th>
                <th className="px-3 py-3">Player</th>
                <th className="px-3 py-3 text-center">Predictions</th>
                <th className="px-3 py-3 text-right">Points</th>
              </tr>
            </thead>

            <tbody>
              {players.map((player, index) => {
                const rank = index + 1;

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
                      <span className="font-semibold text-white">
                        {player.name || player.user_name || "Player"}
                      </span>
                    </td>

                    <td className="px-3 py-4 text-center text-sm text-slate-400">
                      {player.predictions ?? 0}
                    </td>

                    <td className="px-3 py-4 text-right">
                      <span className="font-bold text-green-400">
                        {player.points ?? player.total_points ?? 0}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-4 text-xs text-slate-500">
        Leaderboard refreshes automatically every 10 seconds.
      </p>
    </section>
  );
}
