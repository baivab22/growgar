import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useSocial } from "../../context/SocialContext";
import useAuthNavigation from "../../hooks/useAuthNavigation";
import { roleLabel } from "../../utils/permissions";
import ThemeToggle from "../common/ThemeToggle";
import {
  ArrowUpRight,
  ChevronDown,
  Close,
  Grid,
  Menu,
  Shield,
  Users,
} from "../common/Icons";
import UserLinks from "./UserLinks";
import { assets } from "../../assets/assets";

const HeartIcon = ({ className = "h-3.5 w-3.5" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.7}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <path d="M12 20.5C9.6 18.7 3.5 14.4 3.5 9.6A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2.6c0 4.8-6.1 9.1-8.5 10.9Z" />
  </svg>
);

const BellIcon = ({ className = "h-3.5 w-3.5" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.7}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <path d="M18 9a6 6 0 0 0-12 0c0 6-2 7-2 7h16s-2-1-2-7" />
    <path d="M10 20a2.2 2.2 0 0 0 4 0" />
  </svg>
);

// "Courses" lives in the quick-links row (and the mobile menu below), so it
// is not repeated here. Keeping a single entry avoids an overflowing header.
const navLinks = [{ label: "Verify", to: "/verify-certificate" }];

const mobileLinks = [
  { label: "Home", to: "/" },
  { label: "Courses", to: "/course-list" },
  { label: "Wishlist", to: "/wishlist" },
  { label: "Become an Instructor", to: "/teach" },
];

function Navbar() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, logout, isAdmin, isEducator, isStudent, role } = useAuth();
  const { unreadCount } = useSocial();
  const { goToSignup } = useAuthNavigation();
  const [showMenu, setShowMenu] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [progress, setProgress] = useState(0);
  const accountRef = useRef(null);
  const mobileRef = useRef(null);
  const hamburgerRef = useRef(null);

  useEffect(() => {
    setAvatarError(false);
  }, [user?.imageUrl]);

  // /?auth=instructor (used by the teaching CTA) opens the dedicated signup
  // page with the instructor role pre-selected.
  useEffect(() => {
    const auth = searchParams.get("auth");
    if (!auth || user) return;
    setSearchParams({}, { replace: true });
    goToSignup({
      role: auth === "instructor" ? "instructor" : "student",
      redirect: location.pathname,
    });
  }, [goToSignup, location.pathname, searchParams, setSearchParams, user]);

  useEffect(() => {
    const updateProgress = () => {
      const height = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(height > 0 ? Math.min(100, (window.scrollY / height) * 100) : 0);
    };
    updateProgress();
    window.addEventListener("scroll", updateProgress, { passive: true });
    window.addEventListener("resize", updateProgress);
    return () => {
      window.removeEventListener("scroll", updateProgress);
      window.removeEventListener("resize", updateProgress);
    };
  }, [location.pathname]);

  useEffect(() => {
    setShowMobileMenu(false);
    setShowMenu(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!showMenu && !showMobileMenu) return undefined;

    const handlePointerDown = (event) => {
      if (showMenu && accountRef.current && !accountRef.current.contains(event.target)) {
        setShowMenu(false);
      }
      if (
        showMobileMenu &&
        mobileRef.current &&
        !mobileRef.current.contains(event.target) &&
        !hamburgerRef.current?.contains(event.target)
      ) {
        setShowMobileMenu(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setShowMenu(false);
        setShowMobileMenu(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showMenu, showMobileMenu]);

  const initials =
    (user?.name || "U")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "U";

  const menuLinkClass =
    "group flex items-center justify-between gap-3 whitespace-nowrap border-b border-line/70 px-1 py-2.5 text-sm text-slate-700 transition-colors last:border-b-0 hover:text-cobalt";

  const accountLinks = [
    ...(isStudent ? [["My enrollments", "/my-enrollments", Grid]] : []),
    ...(isStudent ? [["My wishlist", "/wishlist", HeartIcon]] : []),
    [
      unreadCount > 0 ? `Notifications (${unreadCount})` : "Notifications",
      "/notifications",
      BellIcon,
    ],
    ...(isStudent ? [["Purchases & payments", "/payments", Grid]] : []),
    ...(isEducator ? [["Instructor studio", "/educator", Grid]] : []),
    ...(isAdmin ? [["Admin dashboard", "/admin", Shield]] : []),
    ...(isAdmin ? [["Verify payments", "/admin?tab=payments", Shield]] : []),
    ["My profile", "/profile", Users],
  ];

  const accountMenu = user ? (
    <div ref={accountRef} className="relative">
      <button
        type="button"
        onClick={() => setShowMenu((open) => !open)}
        aria-label="Account menu"
        aria-haspopup="true"
        aria-expanded={showMenu}
        className="flex items-center gap-2 rounded-full border border-line bg-card px-2 py-1.5 shadow-hard-sm transition-all hover:-translate-y-0.5 hover:border-cobalt/50 hover:shadow-hard focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/40"
      >
        {user.imageUrl && !avatarError ? (
          <img
            src={user.imageUrl}
            alt=""
            onError={() => setAvatarError(true)}
            className="h-8 w-8 rounded-full object-cover"
          />
        ) : (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-cobalt text-xs font-semibold text-white">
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
        <div
          aria-label="Account menu"
          className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-card border border-line bg-card p-4 shadow-hard animate-slideUp"
        >
          <div className="border-b border-line pb-3">
            <p className="truncate font-display text-lg font-semibold text-ink">
              {user.name || "My account"}
            </p>
            <p className="mono mt-1 text-xs uppercase tracking-[0.08em] text-cobalt">
              {roleLabel(role)}
            </p>
          </div>
          <div className="pt-2">
            {accountLinks.map(([label, to]) => (
              <Link
                key={label}
                to={to}
                onClick={() => setShowMenu(false)}
                className={menuLinkClass}
              >
                <span>{label}</span>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-40 transition group-hover:opacity-100" />
              </Link>
            ))}
            <button
              type="button"
              onClick={() => {
                logout();
                setShowMenu(false);
              }}
              className={`${menuLinkClass} w-full text-left`}
            >
              <span>Log out</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-40 transition group-hover:opacity-100" />
            </button>
          </div>
        </div>
      )}
    </div>
  ) : (
    <div className="flex items-center gap-3">
      <Link
        to="/login"
        className="link-underline hidden font-mono text-xs uppercase tracking-[0.08em] text-slate-600 hover:text-cobalt sm:inline-flex"
      >
        Log in
      </Link>
      <Link
        to="/signup"
        className="ui-btn ui-btn-primary px-3 py-2 text-xs sm:px-4 sm:text-sm"
      >
        <span>Get started</span>
        <ArrowUpRight className="h-4 w-4" />
      </Link>
    </div>
  );

  const visibleMobileLinks = mobileLinks.filter(
    (link) => isStudent || link.to !== "/wishlist"
  );

  const authenticatedMobileLinks = user
    ? [
        ...(isStudent ? [["My learning", "/my-enrollments"]] : []),
        [
          unreadCount > 0 ? `Notifications (${unreadCount})` : "Notifications",
          "/notifications",
        ],
        ...(isStudent ? [["Purchases", "/payments"]] : []),
        ...(isEducator ? [["Instructor studio", "/educator"]] : []),
        ...(isAdmin ? [["Admin dashboard", "/admin"]] : []),
        ...(isStudent ? [["Verify certificate", "/verify-certificate"]] : []),
      ]
    : [];

  return (
    <>
      <nav className="sticky top-0 z-50 border-b border-line bg-canvas/90 backdrop-blur-xl">
        <div
          aria-hidden="true"
          className="absolute left-0 top-0 h-[3px] bg-cobalt transition-[width] duration-150 ease-out"
          style={{ width: `${progress}%` }}
        />
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4 px-4 py-3 sm:px-8 lg:px-14">
          <Link
            to="/"
            aria-label="Growgar home"
            className="group flex shrink-0 items-center"
          >
            <img
              src={assets.growgarLogo}
              alt="Growgar"
              className="brand-logo h-11 w-auto transition-transform duration-200 group-hover:-translate-y-0.5 sm:h-12"
            />
          </Link>

     

          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            {user && <UserLinks />}

                 <div className="hidden shrink-0 items-center gap-6 whitespace-nowrap lg:flex">
            {isStudent &&
              navLinks.map((link) => {
                const active = location.pathname.startsWith(link.to);
                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    className={`link-underline whitespace-nowrap font-mono text-xs uppercase tracking-[0.08em] transition-colors ${
                      active ? "text-cobalt" : "text-slate-600 hover:text-cobalt"
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
          </div>
            <ThemeToggle compact />
            {accountMenu}
            <button
              ref={hamburgerRef}
              type="button"
              onClick={() => setShowMobileMenu((open) => !open)}
              aria-label={showMobileMenu ? "Close menu" : "Open menu"}
              aria-haspopup="true"
              aria-expanded={showMobileMenu}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-card text-ink shadow-hard-sm transition-all hover:border-cobalt/50 hover:shadow-hard lg:hidden"
            >
              {showMobileMenu ? (
                <Close className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>

        {showMobileMenu && (
          <div
            ref={mobileRef}
            aria-label="Site menu"
            className="border-t border-line bg-canvas/95 backdrop-blur-xl lg:hidden"
          >
            <div className="mx-auto flex max-w-[1500px] flex-col px-4 py-3 sm:px-8">
              {[...visibleMobileLinks, ...authenticatedMobileLinks].map(({ label, to }) => (
                <Link
                  key={label}
                  to={to}
                  onClick={() => setShowMobileMenu(false)}
                  className="group flex items-center justify-between gap-3 border-b border-line/70 py-2.5 text-sm text-slate-700 last:border-b-0 hover:text-cobalt"
                >
                  <span className="min-w-0 break-words">{label}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-40 transition group-hover:opacity-100" />
                </Link>
              ))}
              {!user && (
                <div className="mt-4 flex gap-2">
                  <Link
                    to="/login"
                    onClick={() => setShowMobileMenu(false)}
                    className="ui-btn ui-btn-primary flex-1 whitespace-nowrap py-2 text-xs"
                  >
                    Log in
                  </Link>
                  <Link
                    to="/signup"
                    onClick={() => setShowMobileMenu(false)}
                    className="ui-btn flex-1 whitespace-nowrap py-2 text-xs"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </nav>
    </>
  );
}

export default Navbar;
