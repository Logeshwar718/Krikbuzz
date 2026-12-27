
import { useEffect, useState } from "react";
import { Activity, CheckCircle, XCircle, LoaderCircle } from "lucide-react";
import api from "./services/api";

function App() {
    const [status, setStatus] = useState("checking");

    useEffect(() => {
        const checkBackend = async () => {
            try {
                const response = await api.get("/api/health");

                if (response.data.status === "ok") {
                    setStatus("connected");
                } else {
                    setStatus("error");
                }
            } catch (error) {
                console.error("Backend connection failed:", error);
                setStatus("error");
            }
        };

        checkBackend();
    }, []);

    return (
        <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white">
            <div className="text-center">

                <Activity
                    size={48}
                    className="mx-auto mb-5 text-green-400"
                />

                <h1 className="text-5xl font-bold tracking-wider text-green-400">
                    KRIKBUZZ LIVE
                </h1>

                <p className="mt-4 text-slate-400">
                    Your real-time cricket experience starts here.
                </p>

                <div className="mt-7 inline-flex items-center gap-2 rounded-full bg-slate-800 px-5 py-3">

                    {status === "checking" && (
                        <>
                            <LoaderCircle className="animate-spin text-yellow-400" size={18} />
                            <span>Checking backend...</span>
                        </>
                    )}

                    {status === "connected" && (
                        <>
                            <CheckCircle className="text-green-400" size={18} />
                            <span className="text-green-400">
                                Backend Connected
                            </span>
                        </>
                    )}

                    {status === "error" && (
                        <>
                            <XCircle className="text-red-400" size={18} />
                            <span className="text-red-400">
                                Backend Connection Failed
                            </span>
                        </>
                    )}

                </div>
            </div>
        </div>
    );
}

export default App;
