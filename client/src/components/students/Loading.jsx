import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";

function Loading({ label = "Loading...", compact = false }) {
  const { path } = useParams();
  const navigate = useNavigate();

  useEffect(() => {
    if (path) {
      const timer = setTimeout(() => {
        navigate(`/${path}`);
      }, 2000);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [path, navigate]);

  return (
    <div
      className={`flex flex-col items-center justify-center gap-4 ${
        compact ? "py-12" : "min-h-[55vh]"
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="relative h-12 w-12">
        <span className="absolute inset-0 rounded-full border border-line" />
        <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-cobalt motion-reduce:animate-none" />
        <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cobalt" />
      </div>
      <p className="font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
        {label}
      </p>
    </div>
  );
}

export default Loading;
