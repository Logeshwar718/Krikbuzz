
import { useState } from "react";
import api from "../services/api.js";

export default function PredictionPanel({
  matchId = "demo",
  innings = 1,
  legalBalls = 0,
  matchStatus = "live",
}) {
  const [bucket, setBucket] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // The current over becomes locked once its first ball begins.
  const nextOver = Math.ceil(Number(legalBalls || 0) / 6) + 1;

  const isMatchLive = matchStatus === "live";
  const isPredictionAvailable = isMatchLive && nextOver <= 20;

  async function submitPrediction(event) {
    event.preventDefault();

    if (!bucket || loading || !isPredictionAvailable) return;

    setLoading(true);
    setMessage("");
    setError("");

    try {
      const response = await api.post(
        `/api/matches/${matchId}/predictions`,
        {
          innings: Number(innings || 1),
          over: nextOver,
          bucket,
        }
      );

      setMessage(
        response.data.message || "Prediction submitted successfully!"
      );

      setBucket("");
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to submit prediction. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
      <div className="mb-5">
        <h2 className="text-xl font-bold text-white">
          Predict the Next Over
        </h2>

        <p className="mt-1 text-sm text-slate-400">
          Select the total runs you think will be scored in Over {nextOver}.
        </p>

        <p className="mt-2 text-xs text-slate-500">
          Innings {innings} · Over {nextOver}
        </p>
      </div>

      {!isMatchLive ? (
        <div className="rounded-lg bg-slate-800 p-4 text-sm text-slate-300">
          Predictions are unavailable because this match is not live.
        </div>
      ) : !isPredictionAvailable ? (
        <div className="rounded-lg bg-slate-800 p-4 text-sm text-slate-300">
          Predictions for this innings are complete.
        </div>
      ) : (
        <form onSubmit={submitPrediction}>
          <div className="grid grid-cols-3 gap-3">
            {["0-5", "6-10", "11+"].map((option) => (
              <button
                key={option}
                type="button"
                disabled={loading}
                onClick={() => {
                  setBucket(option);
                  setMessage("");
                  setError("");
                }}
                aria-pressed={bucket === option}
                className={`rounded-xl border px-3 py-4 text-center font-bold transition ${
                  bucket === option
                    ? "border-green-400 bg-green-500/20 text-green-400"
                    : "border-slate-700 bg-slate-800 text-white hover:border-green-500"
                } disabled:cursor-not-allowed disabled:opacity-50`}
              >
                {option}

                <span className="mt-1 block text-xs font-normal text-slate-400">
                  runs
                </span>
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={!bucket || loading}
            className="mt-5 w-full rounded-lg bg-green-500 px-4 py-3 font-bold text-black transition hover:bg-green-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading
              ? "Submitting..."
              : `Submit Over ${nextOver} Prediction`}
          </button>
        </form>
      )}

      {message && (
        <p
          role="status"
          className="mt-4 rounded-lg bg-green-500/10 p-3 text-sm text-green-400"
        >
          {message}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-400"
        >
          {error}
        </p>
      )}

      <p className="mt-4 text-xs text-slate-500">
        Correct predictions earn 10 points. Predictions lock once the over begins.
      </p>
    </section>
  );
}
