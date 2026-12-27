
import { useEffect, useState } from "react";
import { CheckCircle2, Lock, LoaderCircle, Target } from "lucide-react";
import api from "../services/api.js";

export default function PredictionPanel({
  matchId = "demo",
  innings = 1,
  legalBalls = 0,
  matchStatus = "live",
  overStarted = false,
}) {
  const [bucket, setBucket] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const nextOver =
    Math.floor(Number(legalBalls || 0) / 6) + 1;

  const predictionOver = overStarted
    ? nextOver + 1
    : nextOver;

  const isMatchLive = matchStatus === "live";
  const isPredictionAvailable =
    isMatchLive && predictionOver <= 20;

  // Reset the prediction state when the target over changes.
  useEffect(() => {
    setBucket("");
    setMessage("");
    setError("");
    setSubmitted(false);
  }, [matchId, innings, predictionOver]);

  async function submitPrediction(event) {
    event.preventDefault();

    if (
      !bucket ||
      loading ||
      submitted ||
      !isPredictionAvailable
    ) {
      return;
    }

    setLoading(true);
    setMessage("");
    setError("");

    try {
      const response = await api.post(
        `/api/matches/${matchId}/predictions`,
        {
          innings: Number(innings || 1),
          over: predictionOver,
          bucket,
        }
      );

      setMessage(
        response.data.message ||
          "Prediction submitted successfully!"
      );

      setSubmitted(true);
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

      {/* Header */}
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">
            Predict the Next Over
          </h2>

          <p className="mt-1 text-sm text-slate-400">
            Predict how many runs will be scored in the next over.
          </p>

          <p className="mt-2 text-xs text-slate-500">
            Innings {innings} · Over {predictionOver}
          </p>
        </div>

        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-green-500/10">
          <Target className="text-green-400" size={21} />
        </div>
      </div>

      {/* Match not live */}
      {!isMatchLive && (
        <div className="rounded-lg bg-slate-800 p-4 text-sm text-slate-300">
          Predictions are unavailable because this match is not live.
        </div>
      )}

      {/* Innings complete */}
      {isMatchLive && !isPredictionAvailable && (
        <div className="flex items-center gap-2 rounded-lg bg-slate-800 p-4 text-sm text-slate-300">
          <Lock size={17} />
          Predictions for this innings are complete.
        </div>
      )}

      {/* Prediction submitted */}
      {isMatchLive && isPredictionAvailable && submitted && (
        <div className="rounded-xl border border-green-500/20 bg-green-500/10 p-4">
          <div className="flex items-center gap-2 text-green-400">
            <CheckCircle2 size={19} />
            <span className="font-bold">
              Prediction submitted!
            </span>
          </div>

          <p className="mt-2 text-sm text-slate-300">
            Your prediction for Over {predictionOver} is{" "}
            <span className="font-bold text-white">
              {bucket} runs
            </span>.
          </p>

          <p className="mt-2 text-xs text-slate-400">
            Your prediction is locked. Good luck!
          </p>
        </div>
      )}

      {/* Prediction form */}
      {isMatchLive &&
        isPredictionAvailable &&
        !submitted && (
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
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-green-500 px-4 py-3 font-bold text-black transition hover:bg-green-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <>
                  <LoaderCircle
                    className="animate-spin"
                    size={18}
                  />
                  Submitting...
                </>
              ) : (
                `Submit Over ${predictionOver} Prediction`
              )}
            </button>
          </form>
        )}

      {/* Success and error messages */}
      {message && !submitted && (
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

      {/* Footer */}
      <div className="mt-5 flex items-start gap-2 border-t border-slate-800 pt-4">
        <Lock
          size={14}
          className="mt-0.5 shrink-0 text-slate-500"
        />

        <p className="text-xs leading-relaxed text-slate-500">
          Correct predictions earn 10 points. Predictions lock once the over begins. Only one prediction per user, innings and over is allowed.
        </p>
      </div>
    </section>
  );
}
