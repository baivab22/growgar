import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Search as SearchIcon } from "../common/Icons";

function SearchBar({ data }) {
  const navigate = useNavigate();
  const [input, setInput] = useState(data || "");
  const lastSyncedRef = useRef(data || "");
  const timerRef = useRef(null);

  useEffect(() => {
    const next = data || "";
    lastSyncedRef.current = next;
    setInput((current) => (current === next ? current : next));
  }, [data]);

  useEffect(() => {
    if (input === lastSyncedRef.current) return undefined;

    timerRef.current = setTimeout(() => {
      const query = input.trim();
      navigate(
        query ? `/course-list/${encodeURIComponent(query)}` : "/course-list",
        { replace: true }
      );
      lastSyncedRef.current = input;
      timerRef.current = null;
    }, 450);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [input, navigate]);

  const onSearchHandler = (event) => {
    event.preventDefault();
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const query = input.trim();
    navigate(
      query ? `/course-list/${encodeURIComponent(query)}` : "/course-list",
      { replace: true }
    );
    lastSyncedRef.current = input;
  };

  return (
    <form
      role="search"
      onSubmit={onSearchHandler}
      className="group flex w-full items-stretch rounded-full border border-line bg-card shadow-hard-sm transition-all focus-within:border-cobalt/50 focus-within:shadow-hard"
    >
      <label htmlFor="course-search-input" className="sr-only">
        Search for courses
      </label>
      <span className="flex items-center rounded-l-full border-r border-line px-4 text-cobalt">
        <SearchIcon className="h-5 w-5" />
      </span>
      <input
        id="course-search-input"
        type="text"
        value={input}
        onChange={(event) => setInput(event.target.value)}
        placeholder="Search the library…"
        className="min-w-0 flex-1 bg-transparent px-3 py-3 text-sm text-ink outline-none placeholder:text-slate-400 sm:text-base"
      />
      <button
        type="submit"
        className="flex items-center gap-2 rounded-full bg-ink px-4 text-xs font-semibold uppercase tracking-[0.08em] text-paper transition-colors hover:bg-cobalt hover:text-white sm:px-6"
      >
        <span className="hidden sm:inline">Search</span>
        <ArrowRight className="h-4 w-4" />
      </button>
    </form>
  );
}

export default SearchBar;
