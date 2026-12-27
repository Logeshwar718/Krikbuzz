
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Activity, LoaderCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Login() {
    const navigate = useNavigate();
    const { login, loading } = useAuth();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        try {
            await login(email, password);
            navigate("/dashboard");

        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Login failed. Please try again."
            );
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4 py-10">

            <div className="w-full max-w-md">

                <div className="text-center mb-8">
                    <Activity className="mx-auto text-green-400 mb-3" size={42} />

                    <h1 className="text-3xl font-bold text-green-400">
                        KRIKBUZZ LIVE
                    </h1>

                    <p className="text-slate-400 mt-2">
                        Welcome back, cricket fan!
                    </p>
                </div>

                <form
                    onSubmit={handleSubmit}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-7 space-y-5"
                >

                    <h2 className="text-2xl font-semibold">
                        Login
                    </h2>

                    {error && (
                        <div role="alert" className="bg-red-500/10 border border-red-500/30 text-red-400 p-3 rounded-lg text-sm">
                            {error}
                        </div>
                    )}

                    <div>
                        <label htmlFor="email" className="block text-sm mb-2 text-slate-300">
                            Email Address
                        </label>

                        <input
                            id="email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                            required
                            autoComplete="email"
                            className="w-full bg-slate-800 border border-slate-700 rounded-lg p-3 outline-none focus:border-green-400"
                        />
                    </div>

                    <div>
                        <label htmlFor="password" className="block text-sm mb-2 text-slate-300">
                            Password
                        </label>

                        <input
                            id="password"
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter your password"
                            required
                            autoComplete="current-password"
                            className="w-full bg-slate-800 border border-slate-700 rounded-lg p-3 outline-none focus:border-green-400"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-green-500 hover:bg-green-600 disabled:opacity-50 text-slate-950 font-bold p-3 rounded-lg flex items-center justify-center gap-2"
                    >
                        {loading && <LoaderCircle className="animate-spin" size={18} />}
                        {loading ? "Logging in..." : "Login"}
                    </button>

                    <p className="text-center text-sm text-slate-400">
                        Don't have an account?{" "}
                        <Link to="/signup" className="text-green-400 hover:underline">
                            Sign up
                        </Link>
                    </p>

                </form>
            </div>
        </div>
    );
}
