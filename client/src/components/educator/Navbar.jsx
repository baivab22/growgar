import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { authPath } from "../../utils/authHelpers";
import ThemeToggle from "../common/ThemeToggle";
import { ArrowUpRight, ChevronDown } from "../common/Icons";
import { assets } from "../../assets/assets";
import { roleLabel } from "../../utils/permissions";

function Navbar() {
  const { user, logout, isEducator, role } = useAuth();
  const [showMenu, setShowMenu] = useState(false);

  const initials =
    (user?.name || "U")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "U";

  return (
    <>
      <nav className="sticky top-0 z-40 border-b border-ink/15 bg-canvas/95 backdrop-blur-md">
        <div className="flex items-center justify-between gap-4 px-4 py-3 md:px-8 lg:px-12">
          <div className="flex min-w-0 items-center gap-4">
            <Link to="/educator" aria-label="Growgar studio home" className="flex items-center">
              <img
                src={assets.growgarLogo}
                alt="Growgar"
                className="brand-logo h-11 w-auto sm:h-12"
              />
            </Link>
            <span className="hidden border border-ink bg-lime px-2 py-1 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-ink sm:inline">
              Studio
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <Link
              to="/"
              className="link-underline hidden whitespace-nowrap font-mono text-xs uppercase tracking-[0.08em] text-slate-600 hover:text-ink sm:inline-flex"
            >
              View site <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
            </Link>
            <ThemeToggle compact />
            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowMenu((open) => !open)}
                  aria-label="Account menu"
                  aria-haspopup="true"
                  aria-expanded={showMenu}
                  className="flex items-center gap-2 border border-ink/20 bg-card px-2 py-1.5 transition-colors hover:border-ink"
                >
                  {user.imageUrl ? (
                    <img
                      src={user.imageUrl}
                      alt=""
                      className="h-7 w-7 rounded-full border border-cobalt/20 object-cover"
                    />
                  ) : (
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-xs font-semibold text-paper">
                      {initials}
                    </span>
                  )}
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-slate-500 transition-transform ${
                      showMenu ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {showMenu && (
                  <div className="absolute right-0 top-full z-50 mt-2 w-64 max-w-[calc(100vw-2rem)] border border-ink bg-card p-4 animate-slideUp">
                    <p className="truncate font-display text-lg font-semibold text-ink">
                      {user.name || "My account"}
                    </p>
                    <p className="mono mt-1 text-xs uppercase tracking-[0.08em] text-accent">
                      {roleLabel(role)}
                    </p>
                    <div className="mt-3 border-t border-line pt-3">
                      {isEducator && (
                        <Link
                          to="/educator"
                          onClick={() => setShowMenu(false)}
                          className="flex items-center justify-between gap-3 whitespace-nowrap py-2 text-sm text-slate-700 hover:text-accent"
                        >
                          Studio <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                        </Link>
                      )}
                      <Link
                        to="/profile"
                        onClick={() => setShowMenu(false)}
                        className="flex items-center justify-between gap-3 whitespace-nowrap py-2 text-sm text-slate-700 hover:text-accent"
                      >
                        My profile <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          logout();
                          setShowMenu(false);
                        }}
                        className="flex w-full items-center justify-between gap-3 whitespace-nowrap py-2 text-left text-sm text-slate-700 hover:text-accent"
                      >
                        Log out <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <Link
                to={authPath("login", { redirect: "/educator" })}
                className="ui-btn ui-btn-primary px-3 py-2 text-xs"
              >
                Sign in <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
              </Link>
            )}
          </div>
        </div>
      </nav>
    </>
  );
}

export default Navbar;
