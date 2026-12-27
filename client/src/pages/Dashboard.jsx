import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    Activity,
    Search,
    RefreshCw,
    LogOut,
    Trophy,
    Radio,
    ShieldCheck,
    CalendarDays,
    Bell,
    BellRing
} from "lucide-react";

import { useAuth } from "../context/AuthContext.jsx";
import api, {
    getPushPublicKey,
    savePushSubscription,
    removePushSubscription
} from "../services/api.js";

function formatOvers(legalBalls) {
    const balls = Number(legalBalls || 0);
    return `${Math.floor(balls / 6)}.${balls % 6}`;
}

function urlBase64ToUint8Array(base64String) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding)
        .replace(/-/g, "+")
        .replace(/_/g, "/");

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; i += 1) {
        outputArray[i] = rawData.charCodeAt(i);
    }

    return outputArray;
}

function MatchCard({ match, onClick }) {
    const innings = match.innings || [];

    const currentInnings =
        innings.find(
            (item) =>
                Number(item.innings_no) === Number(match.current_innings)
        ) || innings[innings.length - 1];

    const runs = currentInnings?.runs ?? match.runs ?? 0;
    const wickets = currentInnings?.wickets ?? match.wickets ?? 0;
    const legalBalls =
        currentInnings?.legal_balls ?? match.legal_balls ?? 0;

    const statusStyles = {
        live: "bg-green-500/15 text-green-400 border-green-500/20",
        upcoming: "bg-blue-500/15 text-blue-300 border-blue-500/20",
        completed: "bg-slate-700/70 text-slate-300 border-slate-600"
    };

    return (
        <button
            type="button"
            onClick={onClick}
            className="group w-full rounded-2xl border border-slate-800 bg-[#10182b] p-5 text-left transition hover:-translate-y-1 hover:border-green-500/50 hover:bg-[#131e34] hover:shadow-xl hover:shadow-green-950/20"
        >
            <div className="mb-6 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm text-slate-400">
                    <CalendarDays size={15} />
                    <span>{match.venue || "Venue not announced"}</span>
                </div>

                <span
                    className={`rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wider ${
                        statusStyles[match.status] || statusStyles.upcoming
                    }`}
                >
                    {match.status || "upcoming"}
                </span>
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                <div>
                    <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-800 text-lg font-black text-green-400">
                        {String(match.team1 || "T1").slice(0, 2).toUpperCase()}
                    </div>

                    <h3 className="break-words text-lg font-extrabold text-white">
                        {match.team1}
                    </h3>
                </div>

                <span className="text-xs font-bold tracking-widest text-slate-500">
                    VS
                </span>

                <div className="text-right">
                    <div className="mb-2 ml-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-800 text-lg font-black text-blue-300">
                        {String(match.team2 || "T2").slice(0, 2).toUpperCase()}
                    </div>

                    <h3 className="break-words text-lg font-extrabold text-white">
                        {match.team2}
                    </h3>
                </div>
            </div>

            <div className="my-5 border-t border-slate-800" />

            {match.status === "upcoming" ? (
                <div className="py-2 text-center">
                    <p className="text-sm font-semibold text-slate-300">
                        Match not started
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                        Open match centre for details
                    </p>
                </div>
            ) : (
                <div className="flex items-end justify-between">
                    <div>
                        <p className="mb-1 text-[10px] uppercase tracking-widest text-slate-500">
                            {currentInnings?.batting_team || "Current score"}
                        </p>

                        <p className="text-3xl font-black tracking-tight text-white">
                            {runs}/{wickets}
                        </p>
                    </div>

                    <div className="text-right">
                        <p className="text-xs text-slate-400">Overs</p>
                        <p className="text-lg font-bold text-slate-200">
                            {formatOvers(legalBalls)}
                        </p>
                    </div>
                </div>
            )}

            <div className="mt-5 flex items-center justify-between text-xs">
                <span className="text-slate-500">Match ID: {match.id}</span>
                <span className="font-semibold text-green-400 transition group-hover:translate-x-1">
                    View match →
                </span>
            </div>
        </button>
    );
}

export default function Dashboard() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();

    const [matches, setMatches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("all");

    const [pushEnabled, setPushEnabled] = useState(false);
    const [pushBusy, setPushBusy] = useState(false);
    const [pushMessage, setPushMessage] = useState("");

    const fetchMatches = useCallback(async (showRefresh = false) => {
        try {
            if (showRefresh) setRefreshing(true);
            setError("");

            const response = await api.get("/api/matches");
            setMatches(response.data.matches || []);
        } catch (err) {
            console.error("Failed to load matches:", err);

            setError(
                err.response?.data?.message ||
                    "Unable to load matches. Check your server connection."
            );
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchMatches();

        const interval = setInterval(() => {
            fetchMatches();
        }, 10000);

        return () => clearInterval(interval);
    }, [fetchMatches]);

    // Check whether this browser already has a push subscription.
    useEffect(() => {
        let cancelled = false;

        async function checkExistingSubscription() {
            if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
                return;
            }

            try {
                const registration =
                    await navigator.serviceWorker.getRegistration("/");

                const subscription =
                    await registration?.pushManager.getSubscription();

                if (!cancelled && subscription) {
                    setPushEnabled(true);
                }
            } catch (err) {
                console.error("Could not check push subscription:", err);
            }
        }

        checkExistingSubscription();

        return () => {
            cancelled = true;
        };
    }, []);

    const enableWicketNotifications = async () => {
        setPushBusy(true);
        setPushMessage("");

        try {
            if (!window.isSecureContext) {
                throw new Error(
                    "Push notifications require HTTPS or localhost."
                );
            }

            if (
                !("serviceWorker" in navigator) ||
                !("PushManager" in window) ||
                !("Notification" in window)
            ) {
                throw new Error(
                    "This browser does not support push notifications."
                );
            }

            if (!localStorage.getItem("krikbuzz_token")) {
                throw new Error("Please log in again to enable notifications.");
            }

            const permission = await Notification.requestPermission();

            if (permission !== "granted") {
                throw new Error(
                    permission === "denied"
                        ? "Notifications are blocked in browser settings."
                        : "Notification permission was not granted."
                );
            }

            const publicKey = await getPushPublicKey();

            if (!publicKey) {
                throw new Error(
                    "Push notifications are not configured on the server yet."
                );
            }

            const registration = await navigator.serviceWorker.register("/sw.js");
            await navigator.serviceWorker.ready;

            let subscription =
                await registration.pushManager.getSubscription();

            if (!subscription) {
                subscription = await registration.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: urlBase64ToUint8Array(publicKey)
                });
            }

            await savePushSubscription(subscription.toJSON());

            setPushEnabled(true);
            setPushMessage("Wicket notifications enabled on this browser.");
        } catch (err) {
            console.error("Could not enable wicket notifications:", err);

            setPushMessage(
                err.response?.data?.message ||
                    err.message ||
                    "Unable to enable notifications."
            );
        } finally {
            setPushBusy(false);
        }
    };

    const disableWicketNotifications = async () => {
        setPushBusy(true);
        setPushMessage("");

        try {
            const registration =
                await navigator.serviceWorker.getRegistration("/");

            const subscription =
                await registration?.pushManager.getSubscription();

            if (subscription) {
                await removePushSubscription(subscription.endpoint);
                await subscription.unsubscribe();
            }

            setPushEnabled(false);
            setPushMessage("Wicket notifications disabled on this browser.");
        } catch (err) {
            console.error("Could not disable wicket notifications:", err);

            setPushMessage(
                err.response?.data?.message ||
                    err.message ||
                    "Unable to disable notifications."
            );
        } finally {
            setPushBusy(false);
        }
    };

    const handlePushToggle = () => {
        if (pushEnabled) {
            disableWicketNotifications();
        } else {
            enableWicketNotifications();
        }
    };

    const filteredMatches = useMemo(() => {
        return matches.filter((match) => {
            const matchesFilter =
                filter === "all" || match.status === filter;

            const query = search.trim().toLowerCase();

            const matchesSearch =
                !query ||
                String(match.team1 || "").toLowerCase().includes(query) ||
                String(match.team2 || "").toLowerCase().includes(query) ||
                String(match.venue || "").toLowerCase().includes(query);

            return matchesFilter && matchesSearch;
        });
    }, [matches, filter, search]);

    const counts = useMemo(
        () => ({
            all: matches.length,
            live: matches.filter((m) => m.status === "live").length,
            upcoming: matches.filter((m) => m.status === "upcoming").length,
            completed: matches.filter((m) => m.status === "completed").length
        }),
        [matches]
    );

    const handleLogout = () => {
        logout();
        navigate("/login");
    };

    const filters = [
        { id: "all", label: "All Matches" },
        { id: "live", label: "Live" },
        { id: "upcoming", label: "Upcoming" },
        { id: "completed", label: "Completed" }
    ];

    return (
        <div className="min-h-screen bg-[#070d1c] text-white">
            <nav className="sticky top-0 z-20 border-b border-slate-800 bg-[#070d1c]/95 px-5 py-4 backdrop-blur md:px-10">
                <div className="mx-auto flex max-w-7xl items-center justify-between">
                    <button
                        onClick={() => navigate("/dashboard")}
                        className="flex items-center gap-3"
                    >
                        <div className="rounded-xl bg-green-500/10 p-2">
                            <Activity className="text-green-400" size={25} />
                        </div>

                        <span className="text-lg font-black tracking-wide">
                            KRIKBUZZ <span className="text-green-400">LIVE</span>
                        </span>
                    </button>

                    <div className="flex items-center gap-3">
                        {user?.role === "admin" && (
                            <button
                                onClick={() => navigate("/admin")}
                                className="hidden items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:border-green-500 sm:flex"
                            >
                                <ShieldCheck size={16} />
                                Admin
                            </button>
                        )}

                        <span className="hidden text-sm text-slate-400 sm:block">
                            {user?.name}
                        </span>

                        <button
                            onClick={handleLogout}
                            title="Logout"
                            className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:border-red-400 hover:text-red-400"
                        >
                            <LogOut size={17} />
                        </button>
                    </div>
                </div>
            </nav>

            <main className="mx-auto max-w-7xl px-5 py-9 md:px-10">
                <section className="relative mb-9 overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-[#14243a] via-[#101a2e] to-[#0d1426] p-7 md:p-10">
                    <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full bg-green-500/10 blur-3xl" />

                    <div className="relative">
                        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-green-500/20 bg-green-500/10 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-green-400">
                            <Radio size={14} />
                            Your cricket destination
                        </div>

                        <h1 className="max-w-2xl text-3xl font-black leading-tight md:text-5xl">
                            Every match.
                            <span className="text-green-400"> Every moment.</span>
                        </h1>

                        <p className="mt-4 max-w-xl text-sm leading-6 text-slate-400 md:text-base">
                            Follow live scores, track every delivery, make predictions
                            and join the conversation.
                        </p>

                        <div className="mt-8 grid max-w-xl grid-cols-3 gap-3">
                            <div className="rounded-xl border border-slate-700/70 bg-black/20 p-3">
                                <p className="text-2xl font-black">{counts.all}</p>
                                <p className="mt-1 text-xs text-slate-400">Matches</p>
                            </div>

                            <div className="rounded-xl border border-green-500/20 bg-green-500/5 p-3">
                                <p className="text-2xl font-black text-green-400">
                                    {counts.live}
                                </p>
                                <p className="mt-1 text-xs text-slate-400">Live now</p>
                            </div>

                            <div className="rounded-xl border border-slate-700/70 bg-black/20 p-3">
                                <p className="text-2xl font-black">{counts.upcoming}</p>
                                <p className="mt-1 text-xs text-slate-400">Upcoming</p>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Wicket notification controls */}
                <section className="mb-9 flex flex-col gap-4 rounded-2xl border border-slate-800 bg-[#10182b] p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                        <div className="rounded-xl bg-green-500/10 p-3 text-green-400">
                            {pushEnabled ? (
                                <BellRing size={22} />
                            ) : (
                                <Bell size={22} />
                            )}
                        </div>

                        <div>
                            <h2 className="font-bold text-white">
                                Wicket alerts
                            </h2>

                            <p className="mt-1 text-sm text-slate-400">
                                Get browser notifications when a wicket falls in a live match.
                            </p>

                            {pushMessage && (
                                <p
                                    role="status"
                                    className="mt-2 text-xs text-slate-300"
                                >
                                    {pushMessage}
                                </p>
                            )}
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handlePushToggle}
                        disabled={pushBusy}
                        className={`flex shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                            pushEnabled
                                ? "border border-slate-600 bg-slate-800 text-slate-200 hover:border-red-400 hover:text-red-300"
                                : "bg-green-500 text-black hover:bg-green-400"
                        }`}
                    >
                        {pushBusy ? (
                            <RefreshCw size={16} className="animate-spin" />
                        ) : pushEnabled ? (
                            <BellRing size={16} />
                        ) : (
                            <Bell size={16} />
                        )}

                        {pushBusy
                            ? "Please wait..."
                            : pushEnabled
                              ? "Disable alerts"
                              : "Enable alerts"}
                    </button>
                </section>

                <section>
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <h2 className="text-2xl font-black">Matches</h2>
                            <p className="mt-1 text-sm text-slate-500">
                                Select a match to enter its match centre.
                            </p>
                        </div>

                        <button
                            onClick={() => fetchMatches(true)}
                            disabled={refreshing}
                            className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 hover:border-green-500 hover:text-green-400 disabled:opacity-50"
                        >
                            <RefreshCw
                                size={15}
                                className={refreshing ? "animate-spin" : ""}
                            />
                            Refresh
                        </button>
                    </div>

                    <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex flex-wrap gap-2">
                            {filters.map((item) => (
                                <button
                                    key={item.id}
                                    onClick={() => setFilter(item.id)}
                                    className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                                        filter === item.id
                                            ? "bg-green-500 text-black"
                                            : "border border-slate-800 bg-[#10182b] text-slate-400 hover:text-white"
                                    }`}
                                >
                                    {item.label}
                                    <span className="ml-2 opacity-70">
                                        {counts[item.id]}
                                    </span>
                                </button>
                            ))}
                        </div>

                        <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#10182b] px-3 py-2.5 lg:w-72">
                            <Search size={17} className="text-slate-500" />
                            <input
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="Search teams or venue..."
                                className="w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-600"
                            />
                        </div>
                    </div>

                    {loading && (
                        <div className="py-20 text-center text-slate-400">
                            <RefreshCw className="mx-auto mb-3 animate-spin" />
                            Loading matches...
                        </div>
                    )}

                    {!loading && error && (
                        <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-5 text-red-300">
                            {error}
                            <button
                                onClick={() => fetchMatches()}
                                className="ml-3 underline"
                            >
                                Try again
                            </button>
                        </div>
                    )}

                    {!loading && !error && filteredMatches.length === 0 && (
                        <div className="rounded-2xl border border-slate-800 bg-[#10182b] px-5 py-16 text-center">
                            <Trophy
                                className="mx-auto mb-4 text-slate-600"
                                size={38}
                            />
                            <h3 className="text-lg font-bold">No matches found</h3>
                            <p className="mt-2 text-sm text-slate-500">
                                Try another filter or search term.
                            </p>
                        </div>
                    )}

                    {!loading && !error && filteredMatches.length > 0 && (
                        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                            {filteredMatches.map((match) => (
                                <MatchCard
                                    key={match.id}
                                    match={match}
                                    onClick={() => navigate(`/matches/${match.id}`)}
                                />
                            ))}
                        </div>
                    )}
                </section>
            </main>
        </div>
    );
}