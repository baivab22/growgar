import { Moon, Sun } from "./Icons";
import { useTheme } from "../../context/ThemeContext";

function ThemeToggle({ compact = false }) {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Light theme" : "Dark theme"}
      className={`ui-btn ui-btn-ghost border-line bg-card/70 ${
        compact ? "h-9 w-9 p-0" : "px-3 py-2"
      }`}
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      {!compact && <span>{isDark ? "Light" : "Dark"}</span>}
    </button>
  );
}

export default ThemeToggle;
