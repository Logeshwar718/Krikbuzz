import { Activity } from "lucide-react";

function App() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white">

      <div className="text-center">

        <div className="flex justify-center mb-5">
          <Activity size={48} className="text-green-400" />
        </div>

        <h1 className="text-5xl font-bold tracking-wider text-green-400">
          KRIKBUZZ LIVE
        </h1>

        <p className="mt-4 text-slate-400">
          Your real-time cricket experience starts here.
        </p>

        <div className="mt-7 inline-flex items-center gap-2 rounded-full bg-green-500/10 px-5 py-2 text-green-400">
          <span className="h-2 w-2 rounded-full bg-green-400"></span>
          Application Ready
        </div>

      </div>

    </div>
  );
}

export default App;