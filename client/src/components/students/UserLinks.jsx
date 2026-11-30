import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useSocial } from "../../context/SocialContext";
import { Book, Shield, ArrowUpRight } from "../common/Icons";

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

const UserLinks = () => {
  const { isEducator, isAdmin, isStudent } = useAuth();
  const { unreadCount } = useSocial();

  const linkClass =
    "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-transparent px-2.5 py-2 font-mono text-xs font-semibold uppercase tracking-[0.08em] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/40";
  const secondaryLinkClass = `${linkClass} text-slate-600 hover:border-line hover:bg-paper hover:text-cobalt`;
  const primaryLinkClass = `${linkClass} border-cobalt/20 bg-lime text-ink hover:bg-cobalt hover:text-white`;

  return (
    <nav
      aria-label="Quick links"
      className="no-scrollbar hidden min-w-0 items-center gap-1 overflow-x-auto sm:gap-2 lg:flex"
    >
      <Link to="/course-list" aria-label="Courses" title="Courses" className={secondaryLinkClass}>
        <Book className="h-3.5 w-3.5" />
        <span className="inline">Courses</span>
      </Link>

      {isStudent && (
        <Link
          to="/wishlist"
          aria-label="My wishlist"
          title="My wishlist"
          className={secondaryLinkClass}
        >
          <HeartIcon />
          <span className="inline">Wishlist</span>
        </Link>
      )}

      <Link
        to="/notifications"
        aria-label={
          unreadCount > 0
            ? `Notifications, ${unreadCount} unread`
            : "Notifications"
        }
        title="Notifications"
        className={`${secondaryLinkClass} relative`}
      >
        <BellIcon />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-0 top-0 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-line bg-accent px-0.5 font-mono text-[9px] font-bold text-ink"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
        <span className="inline">Alerts</span>
      </Link>

      {isEducator && (
        <Link
          to="/educator"
          aria-label="Instructor studio"
          title="Instructor studio"
          className={primaryLinkClass}
        >
          <Book className="h-3.5 w-3.5" />
          <span className="inline">Instructor Studio</span>
        </Link>
      )}

      {isAdmin && (
        <Link
          to="/admin"
          aria-label="Admin dashboard"
          title="Admin dashboard"
          className={secondaryLinkClass}
        >
          <Shield className="h-3.5 w-3.5" />
          <span className="inline">Admin</span>
        </Link>
      )}

      {isStudent && (
        <Link
          to="/my-enrollments"
          aria-label="My enrollments"
          title="My enrollments"
          className={secondaryLinkClass}
        >
          <ArrowUpRight className="h-3.5 w-3.5" />
          <span className="inline">My Enrollments</span>
        </Link>
      )}

      {isStudent && (
        <Link
          to="/payments"
          aria-label="My payments"
          title="My payments"
          className={secondaryLinkClass}
        >
          <Book className="h-3.5 w-3.5" />
          <span className="inline">Purchases</span>
        </Link>
      )}

      {isAdmin && (
        <Link
          to="/admin?tab=payments"
          aria-label="Verify payments"
          title="Verify course payments"
          className={secondaryLinkClass}
        >
          <Shield className="h-3.5 w-3.5" />
          <span className="inline">Verify payments</span>
        </Link>
      )}
    </nav>
  );
};

export default UserLinks;
