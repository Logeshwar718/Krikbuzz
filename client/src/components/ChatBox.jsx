
import { useCallback, useEffect, useRef, useState } from "react";
import {
  MessageCircle,
  Sparkles,
  ShieldCheck,
  Send,
  Smile,
  Wifi,
  WifiOff,
  LoaderCircle,
  RefreshCw,
  Bot,
  CircleHelp,
} from "lucide-react";

import api from "../services/api.js";

const WS_URL = "ws://localhost:5000/ws";

const EMOJIS = ["😀", "😂", "🔥", "👏", "❤️", "🏏", "💛", "😮", "🙌", "💯"];

const SUGGESTED_QUESTIONS = [
  "Who is currently batting?",
  "What happened in the last over?",
  "How is the match progressing?",
  "Who is performing better?",
];

function getInitial(name) {
  return (name || "F").trim().charAt(0).toUpperCase();
}

function getAvatarColor(name) {
  const colors = [
    "bg-violet-600",
    "bg-blue-600",
    "bg-emerald-600",
    "bg-orange-600",
    "bg-pink-600",
    "bg-cyan-600",
  ];

  const value = (name || "Fan")
    .split("")
    .reduce((sum, char) => sum + char.charCodeAt(0), 0);

  return colors[value % colors.length];
}

function formatTime(date) {
  if (!date) return "";

  return new Date(date).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ChatBox({ matchId = "demo" }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const [activeTab, setActiveTab] = useState("chat");
  const [connectionStatus, setConnectionStatus] = useState("connecting");

  const [showEmojis, setShowEmojis] = useState(false);

  const [aiCommentary, setAiCommentary] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");

  const [askQuestion, setAskQuestion] = useState("");
  const [askAnswer, setAskAnswer] = useState("");
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState("");

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const socketRef = useRef(null);

  const addMessage = useCallback((newMessage) => {
    if (!newMessage?.id) return;

    setMessages((previous) => {
      if (
        previous.some(
          (item) => String(item.id) === String(newMessage.id)
        )
      ) {
        return previous;
      }

      return [...previous, newMessage].slice(-50);
    });
  }, []);

  // Load previous chat messages.
  useEffect(() => {
    let cancelled = false;

    async function loadMessages() {
      try {
        const response = await api.get(
          `/api/matches/${matchId}/chat`
        );

        if (!cancelled) {
          setMessages(response.data.messages || []);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message ||
              "Unable to load chat messages."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    setLoading(true);
    setMessages([]);
    loadMessages();

    return () => {
      cancelled = true;
    };
  }, [matchId]);

  // Authenticated real-time WebSocket.
  useEffect(() => {
    let socket;
    let reconnectTimer;
    let retryDelay = 1000;
    let cancelled = false;

    function connect() {
      if (cancelled) return;

      const token = localStorage.getItem("krikbuzz_token");

      if (!token) {
        setConnectionStatus("disconnected");
        setError("Please log in to connect to live chat.");
        return;
      }

      setConnectionStatus("connecting");

      const wsUrl =
        `${WS_URL}?matchId=${encodeURIComponent(matchId)}` +
        `&since=0` +
        `&token=${encodeURIComponent(token)}`;

      socket = new WebSocket(wsUrl);
      socketRef.current = socket;

      socket.onopen = () => {
        if (cancelled) return;

        retryDelay = 1000;
        setConnectionStatus("connected");
        setError("");
      };

      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);

          if (payload.type === "chat" && payload.data) {
            addMessage(payload.data);
          }
        } catch (err) {
          console.error("Invalid WebSocket message:", err);
        }
      };

      socket.onclose = (event) => {
        if (cancelled) return;

        setConnectionStatus("disconnected");

        if (event.code === 1008) {
          setError("Chat authentication failed. Please log in again.");
          return;
        }

        setConnectionStatus("reconnecting");

        reconnectTimer = setTimeout(() => {
          connect();
          retryDelay = Math.min(retryDelay * 2, 10000);
        }, retryDelay);
      };

      socket.onerror = (err) => {
        console.error("Chat WebSocket error:", err);
        socket.close();
      };
    }

    connect();

    return () => {
      cancelled = true;
      clearTimeout(reconnectTimer);
      socket?.close();
      socketRef.current = null;
    };
  }, [matchId, addMessage]);

  // Auto-scroll chat messages.
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages, activeTab]);

  // Fetch AI commentary.
  async function loadAIInsights() {
    if (aiLoading) return;

    setAiLoading(true);
    setAiError("");

    try {
      const response = await api.get(
        `/api/matches/${matchId}/ai-commentary`
      );

      setAiCommentary(response.data.commentary || "");
    } catch (err) {
      setAiError(
        err.response?.data?.message ||
          "Unable to generate AI insights."
      );
    } finally {
      setAiLoading(false);
    }
  }

  // Ask a question about the current match.
  async function handleAskMatch(event) {
    event.preventDefault();

    const question = askQuestion.trim();

    if (!question || asking) return;

    if (question.length > 500) {
      setAskError("Question cannot exceed 500 characters.");
      return;
    }

    setAsking(true);
    setAskError("");
    setAskAnswer("");

    try {
      const response = await api.post(
        `/api/matches/${matchId}/ask`,
        { question }
      );

      setAskAnswer(
        response.data.answer || "No answer was returned."
      );
    } catch (err) {
      setAskError(
        err.response?.data?.message ||
          "Unable to answer your question. Please try again."
      );
    } finally {
      setAsking(false);
    }
  }

  function handleTabChange(tab) {
    setActiveTab(tab);

    if (tab === "insights" && !aiCommentary) {
      loadAIInsights();
    }
  }

  async function sendMessage(event) {
    event.preventDefault();

    const messageText = text.trim();

    if (!messageText || sending) return;

    if (messageText.length > 500) {
      setError("Message cannot exceed 500 characters.");
      return;
    }

    setSending(true);
    setError("");

    try {
      const response = await api.post(
        `/api/matches/${matchId}/chat`,
        {
          text: messageText,
        }
      );

      if (response.data.data) {
        addMessage(response.data.data);
      }

      setText("");
      setShowEmojis(false);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to send your message."
      );
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  function addEmoji(emoji) {
    setText((previous) => `${previous}${emoji}`);
    inputRef.current?.focus();
    setShowEmojis(false);
  }

  function useSuggestedQuestion(question) {
    setAskQuestion(question);
    setAskAnswer("");
    setAskError("");
  }

  return (
    <section className="flex h-[650px] min-h-[500px] flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0b1120] shadow-xl">

      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-500/10">
            <MessageCircle className="text-green-400" size={23} />
          </div>

          <div>
            <h2 className="text-lg font-bold text-white">
              Live Match Chat
            </h2>

            <div className="mt-1 flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  connectionStatus === "connected"
                    ? "bg-green-400"
                    : connectionStatus === "reconnecting"
                      ? "animate-pulse bg-yellow-400"
                      : "bg-red-400"
                }`}
              />

              <span className="text-xs text-slate-400">
                {connectionStatus === "connected"
                  ? "Connected to live chat"
                  : connectionStatus === "reconnecting"
                    ? "Reconnecting..."
                    : "Disconnected"}
              </span>
            </div>
          </div>
        </div>

        <div
          className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold ${
            connectionStatus === "connected"
              ? "border-green-500/30 bg-green-500/10 text-green-400"
              : "border-slate-700 bg-slate-800 text-slate-400"
          }`}
        >
          {connectionStatus === "connected" ? (
            <Wifi size={14} />
          ) : (
            <WifiOff size={14} />
          )}

          {connectionStatus === "connected" ? "LIVE" : "OFFLINE"}
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-slate-800">
        <button
          onClick={() => handleTabChange("chat")}
          className={`flex items-center justify-center gap-2 border-b-2 px-2 py-4 text-sm font-semibold transition ${
            activeTab === "chat"
              ? "border-green-400 text-green-400"
              : "border-transparent text-slate-400 hover:text-white"
          }`}
        >
          <MessageCircle size={17} />
          Chat
        </button>

        <button
          onClick={() => handleTabChange("insights")}
          className={`flex items-center justify-center gap-2 border-b-2 px-2 py-4 text-sm font-semibold transition ${
            activeTab === "insights"
              ? "border-green-400 text-green-400"
              : "border-transparent text-slate-400 hover:text-white"
          }`}
        >
          <Sparkles size={17} />
          AI Insights
        </button>

        <button
          onClick={() => handleTabChange("guidelines")}
          className={`flex items-center justify-center gap-2 border-b-2 px-2 py-4 text-sm font-semibold transition ${
            activeTab === "guidelines"
              ? "border-green-400 text-green-400"
              : "border-transparent text-slate-400 hover:text-white"
          }`}
        >
          <ShieldCheck size={17} />
          Rules
        </button>
      </div>

      {/* Chat Tab */}
      {activeTab === "chat" && (
        <>
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 [scrollbar-color:#334155_transparent] [scrollbar-width:thin]">

            {loading && (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400">
                <LoaderCircle className="animate-spin" size={18} />
                Loading messages...
              </div>
            )}

            {!loading && messages.length === 0 && (
              <div className="flex h-full min-h-48 flex-col items-center justify-center text-center">
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-slate-800">
                  <MessageCircle className="text-slate-400" size={25} />
                </div>

                <p className="font-semibold text-white">
                  No messages yet
                </p>

                <p className="mt-1 text-sm text-slate-400">
                  Start the conversation with fellow cricket fans!
                </p>
              </div>
            )}

            {messages.map((message) => {
              const name = message.user_name || "Fan";

              return (
                <div
                  key={message.id}
                  className="flex items-start gap-3"
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${getAvatarColor(name)}`}
                  >
                    {getInitial(name)}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white">
                        {name}
                      </span>

                      <span className="text-xs text-slate-500">
                        {formatTime(message.created_at)}
                      </span>
                    </div>

                    <div className="inline-block max-w-full rounded-2xl rounded-tl-sm border border-slate-700/70 bg-slate-800/80 px-4 py-2.5">
                      <p className="break-words text-sm leading-relaxed text-slate-100">
                        {message.text}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}

            <div ref={messagesEndRef} />
          </div>

          {error && (
            <div
              role="alert"
              className="mx-4 mb-2 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300"
            >
              {error}
            </div>
          )}

          {/* Emoji Picker */}
          {showEmojis && (
            <div className="mx-4 mb-2 flex flex-wrap gap-2 rounded-xl border border-slate-700 bg-slate-800 p-3">
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => addEmoji(emoji)}
                  className="rounded-lg p-2 text-xl transition hover:bg-slate-700"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {/* Message Composer */}
          <form
            onSubmit={sendMessage}
            className="border-t border-slate-800 bg-[#0d1527] p-4"
          >
            <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 p-2 transition focus-within:border-green-500/70">
              <button
                type="button"
                onClick={() => setShowEmojis((previous) => !previous)}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-yellow-400"
                title="Add emoji"
              >
                <Smile size={21} />
              </button>

              <input
                ref={inputRef}
                type="text"
                value={text}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !sending
                  ) {
                    event.preventDefault();
                    sendMessage(event);
                  }
                }}
                placeholder="Share your thoughts..."
                maxLength={500}
                disabled={sending}
                className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-white outline-none placeholder:text-slate-500"
              />

              <span className="hidden text-xs text-slate-600 sm:block">
                {text.length}/500
              </span>

              <button
                type="submit"
                disabled={sending || !text.trim()}
                className="flex h-10 w-11 items-center justify-center rounded-lg bg-green-500 text-black transition hover:bg-green-400 disabled:cursor-not-allowed disabled:opacity-40"
                title="Send message"
              >
                {sending ? (
                  <LoaderCircle className="animate-spin" size={19} />
                ) : (
                  <Send size={19} />
                )}
              </button>
            </div>

            <p className="mt-2 text-center text-xs text-slate-500">
              Keep it friendly. Messages are protected by AI moderation.
            </p>
          </form>
        </>
      )}

      {/* AI Insights Tab */}
      {activeTab === "insights" && (
        <div className="flex-1 space-y-5 overflow-y-auto p-5">

          {/* AI Commentary */}
          <div className="rounded-2xl border border-green-500/20 bg-gradient-to-br from-green-500/10 to-slate-900 p-5">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-500/15">
                <Sparkles className="text-green-400" size={23} />
              </div>

              <div>
                <h3 className="font-bold text-white">
                  AI Match Commentary
                </h3>

                <p className="text-xs text-slate-400">
                  Powered by Groq AI
                </p>
              </div>
            </div>

            {aiLoading ? (
              <div className="flex items-center gap-2 py-8 text-sm text-slate-400">
                <LoaderCircle className="animate-spin" size={18} />
                Generating match insights...
              </div>
            ) : aiError ? (
              <div className="rounded-lg bg-red-500/10 p-3 text-sm text-red-300">
                {aiError}
              </div>
            ) : aiCommentary ? (
              <p className="text-sm leading-7 text-slate-200">
                {aiCommentary}
              </p>
            ) : (
              <p className="text-sm text-slate-400">
                Get an AI-generated commentary update based on the latest match data.
              </p>
            )}

            <button
              onClick={loadAIInsights}
              disabled={aiLoading}
              className="mt-5 flex items-center gap-2 rounded-lg bg-green-500 px-4 py-2.5 text-sm font-bold text-black transition hover:bg-green-400 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={aiLoading ? "animate-spin" : ""}
              />
              Refresh Insights
            </button>
          </div>

          {/* Ask the Match */}
          <div className="rounded-2xl border border-violet-500/20 bg-gradient-to-br from-violet-500/10 to-slate-900 p-5">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/15">
                <Bot className="text-violet-400" size={23} />
              </div>

              <div>
                <h3 className="font-bold text-white">
                  Ask the Match
                </h3>

                <p className="text-xs text-slate-400">
                  Ask questions about live match data
                </p>
              </div>
            </div>

            <form onSubmit={handleAskMatch}>
              <label
                htmlFor="match-question"
                className="mb-2 block text-sm font-medium text-slate-300"
              >
                Your question
              </label>

              <textarea
                id="match-question"
                value={askQuestion}
                onChange={(event) => setAskQuestion(event.target.value)}
                placeholder="Ask anything about this match..."
                maxLength={500}
                rows={3}
                disabled={asking}
                className="w-full resize-none rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-violet-500"
              />

              <div className="mt-2 flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  {askQuestion.length}/500
                </span>

                <button
                  type="submit"
                  disabled={asking || !askQuestion.trim()}
                  className="flex items-center gap-2 rounded-lg bg-violet-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {asking ? (
                    <>
                      <LoaderCircle className="animate-spin" size={16} />
                      Thinking...
                    </>
                  ) : (
                    <>
                      <Send size={16} />
                      Ask AI
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Suggested questions */}
            <div className="mt-5">
              <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <CircleHelp size={14} />
                Try asking
              </p>

              <div className="flex flex-wrap gap-2">
                {SUGGESTED_QUESTIONS.map((question) => (
                  <button
                    key={question}
                    type="button"
                    disabled={asking}
                    onClick={() => useSuggestedQuestion(question)}
                    className="rounded-full border border-slate-700 bg-slate-800/80 px-3 py-2 text-left text-xs text-slate-300 transition hover:border-violet-500/50 hover:bg-violet-500/10 hover:text-white disabled:opacity-50"
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>

            {/* AI Answer */}
            {askError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300"
              >
                {askError}
              </div>
            )}

            {askAnswer && (
              <div className="mt-5 rounded-xl border border-violet-500/20 bg-slate-950/60 p-4">
                <div className="mb-3 flex items-center gap-2">
                  <Bot size={18} className="text-violet-400" />
                  <span className="text-sm font-bold text-violet-300">
                    AI Match Assistant
                  </span>
                </div>

                <p className="whitespace-pre-wrap text-sm leading-7 text-slate-200">
                  {askAnswer}
                </p>
              </div>
            )}
          </div>

          <p className="text-xs leading-relaxed text-slate-500">
            AI responses are generated using the match information currently available in Krikbuzz Live. Answers may be limited by the available match data.
          </p>
        </div>
      )}

      {/* Guidelines Tab */}
      {activeTab === "guidelines" && (
        <div className="flex-1 overflow-y-auto p-5">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-500/10">
              <ShieldCheck className="text-green-400" size={23} />
            </div>

            <div>
              <h3 className="font-bold text-white">
                Community Guidelines
              </h3>

              <p className="text-xs text-slate-400">
                Help keep the cricket conversation enjoyable.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {[
              {
                title: "Respect everyone",
                description:
                  "Treat other cricket fans with respect, even when opinions differ.",
              },
              {
                title: "Keep it cricket-related",
                description:
                  "Share match reactions, predictions and cricket discussions.",
              },
              {
                title: "Avoid abusive content",
                description:
                  "Threats, harassment and hate speech are not allowed.",
              },
              {
                title: "No spam",
                description:
                  "Avoid repeated messages and irrelevant promotions.",
              },
            ].map((rule, index) => (
              <div
                key={index}
                className="rounded-xl border border-slate-800 bg-slate-800/50 p-4"
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-green-500/10 text-xs font-bold text-green-400">
                    {index + 1}
                  </span>

                  <div>
                    <h4 className="text-sm font-semibold text-white">
                      {rule.title}
                    </h4>

                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                      {rule.description}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 rounded-xl border border-green-500/20 bg-green-500/5 p-4">
            <p className="text-xs leading-relaxed text-green-300">
              Messages are checked by AI moderation before they appear in the live chat.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
