
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Plus,
  RefreshCw,
  Trophy,
  CalendarDays,
  MapPin,
  Play,
  CheckCircle,
  Trash2,
  X,
  ShieldCheck,
  LoaderCircle,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import api from "../services/api.js";
import { useAuth } from "../context/AuthContext.jsx";

const initialForm = {
  team1: "",
  team2: "",
  venue: "",
};

export default function AdminDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(initialForm);

  const [filter, setFilter] = useState("all");
  const [actionId, setActionId] = useState("");

  const fetchMatches = useCallback(async () => {
    try {
      setError("");
      const response = await api.get("/api/matches");
      setMatches(response.data.matches || []);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to load matches."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMatches();
  }, [fetchMatches]);

  async function createMatch(event) {
    event.preventDefault();

    if (submitting) return;

    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const response = await api.post("/api/matches", form);

      setSuccess(response.data.message || "Match created successfully!");
      setForm(initialForm);
      setShowForm(false);

      await fetchMatches();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to create match."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function changeStatus(match, status) {
    const confirmation =
      status === "live"
        ? `Start ${match.team1} vs ${match.team2}?`
        : `Complete ${match.team1} vs ${match.team2}?`;

    if (!window.confirm(confirmation)) return;

    setActionId(match.id);
    setError("");
    setSuccess("");

    try {
      await api.patch(`/api/matches/${match.id}/status`, {
        status,
        battingTeam: match.team1,
      });

      setSuccess(
        status === "live"
          ? "Match started successfully."
          : "Match completed successfully."
      );

      await fetchMatches();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to update match."
      );
    } finally {
      setActionId("");
    }
  }

  async function deleteMatch(match) {
    if (!window.confirm(`Delete ${match.team1} vs ${match.team2}?`)) {
      return;
    }

    setActionId(match.id);
    setError("");
    setSuccess("");

    try {
      await api.delete(`/api/matches/${match.id}`);

      setSuccess("Match deleted successfully.");
      await fetchMatches();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to delete match."
      );
    } finally {
      setActionId("");
    }
  }

  function handleLogout() {
    logout();
    navigate("/login");
  }

  const filteredMatches = matches.filter((match) => {
    return filter === "all" || match.status === filter;
  });

  const liveCount = matches.filter((m) => m.status === "live").length;
  const upcomingCount = matches.filter((m) => m.status === "upcoming").length;
  const completedCount = matches.filter((m) => m.status === "completed").length;

  return (
    <div className="min-h-screen bg-[#070b16] text-white">
      {/* Navigation */}
      <nav className="sticky top-0 z-20 border-b border-slate-800 bg-[#070b16]/95 px-5 py-4 backdrop-blur md:px-10">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link to="/dashboard" className="flex items-center gap-3">
            <Activity className="text-green-400" size={28} />
            <span className="text-lg font-black tracking-wide">
              KRIKBUZZ <span className="text-green-400">LIVE</span>
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-2 rounded-full border border-green-500/20 bg-green-500/10 px-3 py-2 text-xs font-semibold text-green-400 sm:flex">
              <ShieldCheck size={15} />
              ADMIN
            </span>

            <button
              onClick={handleLogout}
              className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800"
            >
              Logout
            </button>
          </div>
        </div>
      </nav>

      <main className="mx-auto max-w-7xl px-5 py-9 md:px-10">
        {/* Heading */}
        <div className="mb-9 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.25em] text-green-400">
              Match operations
            </p>

            <h1 className="text-3xl font-black md:text-4xl">
              Admin Dashboard
            </h1>

            <p className="mt-2 text-sm text-slate-400">
              Welcome back, {user?.name || "Administrator"}.
              Manage your cricket matches here.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              to="/dashboard"
              className="flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-3 text-sm font-semibold hover:bg-slate-800"
            >
              <ArrowLeft size={17} />
              Fan Dashboard
            </Link>

            <button
              onClick={() => setShowForm(true)}
              className="flex items-center gap-2 rounded-xl bg-green-500 px-5 py-3 text-sm font-bold text-black transition hover:bg-green-400"
            >
              <Plus size={19} />
              Create Match
            </button>
          </div>
        </div>

        {/* Notifications */}
        {error && (
          <div className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-300">
            {success}
          </div>
        )}

        {/* Statistics */}
        <div className="mb-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: "Total Matches",
              value: matches.length,
              icon: Trophy,
              color: "text-white",
            },
            {
              label: "Live Matches",
              value: liveCount,
              icon: Activity,
              color: "text-green-400",
            },
            {
              label: "Upcoming",
              value: upcomingCount,
              icon: CalendarDays,
              color: "text-blue-400",
            },
            {
              label: "Completed",
              value: completedCount,
              icon: CheckCircle,
              color: "text-purple-400",
            },
          ].map((item) => {
            const Icon = item.icon;

            return (
              <div
                key={item.label}
                className="rounded-2xl border border-slate-800 bg-[#101827] p-5"
              >
                <div className="mb-5 flex items-center justify-between">
                  <span className="text-sm text-slate-400">
                    {item.label}
                  </span>
                  <Icon className={item.color} size={21} />
                </div>

                <div className={`text-3xl font-black ${item.color}`}>
                  {item.value}
                </div>
              </div>
            );
          })}
        </div>

        {/* Match Management */}
        <section className="overflow-hidden rounded-2xl border border-slate-800 bg-[#101827]">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 p-5 md:p-6">
            <div>
              <h2 className="text-xl font-bold">Match Management</h2>
              <p className="mt-1 text-sm text-slate-400">
                Create and control your cricket matches.
              </p>
            </div>

            <button
              onClick={fetchMatches}
              className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm hover:bg-slate-800"
            >
              <RefreshCw size={15} />
              Refresh
            </button>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap gap-2 border-b border-slate-800 p-5">
            {["all", "live", "upcoming", "completed"].map((item) => (
              <button
                key={item}
                onClick={() => setFilter(item)}
                className={`rounded-lg px-4 py-2 text-xs font-bold capitalize transition ${
                  filter === item
                    ? "bg-green-500 text-black"
                    : "bg-slate-800 text-slate-400 hover:text-white"
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="flex justify-center gap-2 p-12 text-slate-400">
              <LoaderCircle className="animate-spin" size={20} />
              Loading matches...
            </div>
          ) : filteredMatches.length === 0 ? (
            <div className="p-12 text-center">
              <Trophy className="mx-auto mb-4 text-slate-600" size={40} />
              <h3 className="font-bold">No matches found</h3>
              <p className="mt-2 text-sm text-slate-400">
                Create your first cricket match to get started.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800">
              {filteredMatches.map((match) => (
                <div
                  key={match.id}
                  className="p-5 transition hover:bg-slate-800/30 md:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="mb-3 flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase ${
                            match.status === "live"
                              ? "bg-green-500/15 text-green-400"
                              : match.status === "completed"
                                ? "bg-purple-500/15 text-purple-400"
                                : "bg-blue-500/15 text-blue-400"
                          }`}
                        >
                          {match.status}
                        </span>

                        <span className="text-xs text-slate-500">
                          ID: {match.id}
                        </span>
                      </div>

                      <h3 className="text-lg font-black md:text-xl">
                        {match.team1}
                        <span className="mx-2 text-slate-600">vs</span>
                        {match.team2}
                      </h3>

                      <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-400">
                        <span className="flex items-center gap-1">
                          <MapPin size={14} />
                          {match.venue || "Venue not specified"}
                        </span>

                        {match.status === "live" && (
                          <span className="font-semibold text-green-400">
                            {match.runs}/{match.wickets} · {Math.floor(
                              Number(match.legal_balls || 0) / 6
                            )}.{Number(match.legal_balls || 0) % 6} overs
                          </span>
                        )}
                      </div>

                      {match.result?.message && (
                        <p className="mt-3 text-sm text-green-400">
                          {match.result.message}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Link
                        to={`/matches/${encodeURIComponent(match.id)}`}
                        className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-700"
                      >
                        View Match
                      </Link>

                      {match.status === "upcoming" && (
                        <>
                          <button
                            disabled={actionId === match.id}
                            onClick={() => changeStatus(match, "live")}
                            className="flex items-center gap-1 rounded-lg bg-green-500 px-3 py-2 text-xs font-bold text-black hover:bg-green-400 disabled:opacity-50"
                          >
                            <Play size={14} />
                            Start
                          </button>

                          <button
                            disabled={actionId === match.id}
                            onClick={() => deleteMatch(match)}
                            className="rounded-lg border border-red-500/30 p-2 text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                            title="Delete match"
                          >
                            <Trash2 size={15} />
                          </button>
                        </>
                      )}

                      {match.status === "live" && (
                        <button
                          disabled={actionId === match.id}
                          onClick={() => changeStatus(match, "completed")}
                          className="rounded-lg border border-purple-500/30 px-3 py-2 text-xs font-semibold text-purple-300 hover:bg-purple-500/10 disabled:opacity-50"
                        >
                          Complete
                        </button>
                      )}

                      {actionId === match.id && (
                        <LoaderCircle
                          className="animate-spin text-green-400"
                          size={18}
                        />
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Create Match Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-lg rounded-2xl border border-slate-700 bg-[#101827] shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 p-5">
              <div>
                <h2 className="text-xl font-black">Create New Match</h2>
                <p className="mt-1 text-xs text-slate-400">
                  Add a fixture to Krikbuzz Live.
                </p>
              </div>

              <button
                onClick={() => setShowForm(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={createMatch} className="space-y-5 p-5">
              {[
                {
                  key: "team1",
                  label: "First Team",
                  placeholder: "e.g. Chennai Super Kings",
                },
                {
                  key: "team2",
                  label: "Second Team",
                  placeholder: "e.g. Mumbai Indians",
                },
                {
                  key: "venue",
                  label: "Stadium / Venue",
                  placeholder: "e.g. M. A. Chidambaram Stadium",
                },
              ].map((field) => (
                <div key={field.key}>
                  <label className="mb-2 block text-sm font-semibold text-slate-300">
                    {field.label}
                  </label>

                  <input
                    required
                    maxLength={field.key === "venue" ? 150 : 100}
                    value={form[field.key]}
                    onChange={(event) =>
                      setForm((previous) => ({
                        ...previous,
                        [field.key]: event.target.value,
                      }))
                    }
                    placeholder={field.placeholder}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-green-500"
                  />
                </div>
              ))}

              <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3 text-xs leading-relaxed text-blue-300">
                New matches are created with Upcoming status. You can start them from the match management screen.
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="flex-1 rounded-xl border border-slate-700 py-3 text-sm font-semibold hover:bg-slate-800"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-green-500 py-3 text-sm font-bold text-black hover:bg-green-400 disabled:opacity-50"
                >
                  {submitting ? (
                    <LoaderCircle className="animate-spin" size={17} />
                  ) : (
                    <Plus size={17} />
                  )}
                  Create Match
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
