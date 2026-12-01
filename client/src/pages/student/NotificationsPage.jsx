import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { useAuth } from "../../context/AuthContext";
import { useSocial } from "../../context/SocialContext";
import Footer from "../../components/students/Footer";
import Loading from "../../components/students/Loading";
import EmptySection from "../../components/common/EmptySection";
import useAuthNavigation from "../../hooks/useAuthNavigation";
import { ArrowRight, Check } from "../../components/common/Icons";
import { assets } from "../../assets/assets";

const formatTimestamp = (value) =>
  value
    ? new Date(value).toLocaleString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";

const typeLabel = (type) =>
  String(type || "system")
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const notificationTarget = (notification) => {
  const data = notification?.data || {};
  if (data.courseId) return `/course/${encodeURIComponent(data.courseId)}`;
  if (data.certificateId) {
    return `/certificate/${encodeURIComponent(data.certificateId)}`;
  }
  return null;
};

const safeHttpUrl = (value) => {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
};

function NotificationsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    notifications,
    unreadCount,
    loading,
    refreshNotifications,
    markNotificationRead,
    markAllRead,
  } = useSocial();
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [actionError, setActionError] = useState(null);
  const { goToLogin } = useAuthNavigation();

  useEffect(() => {
    if (user) refreshNotifications();
  }, [refreshNotifications, user]);

  const markOne = async (notification) => {
    if (notification.read || busyId) return;
    setBusyId(notification.notificationId);
    setActionError(null);
    try {
      await markNotificationRead(notification.notificationId);
    } catch (error) {
      const message = error?.message || "Could not mark this notification as read.";
      setActionError(message);
      toast.error(message);
    } finally {
      setBusyId(null);
    }
  };

  const markEverything = async () => {
    setMarkingAll(true);
    setActionError(null);
    try {
      await markAllRead();
      toast.success("All notifications marked as read");
    } catch (error) {
      const message = error?.message || "Could not update your notifications.";
      setActionError(message);
      toast.error(message);
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <>
      <div className="ui-page min-h-[70vh]">
        <header className="flex flex-wrap items-end justify-between gap-5 border-b border-ink/20 pb-6">
          <div>
            <p className="eyebrow">Account / Updates</p>
            <h1 className="display mt-2 text-4xl font-semibold text-ink md:text-5xl">
              Notifications
            </h1>
            <p className="mt-3 text-sm text-slate-600" aria-live="polite">
              {unreadCount > 0
                ? `${unreadCount} unread update${unreadCount === 1 ? "" : "s"}.`
                : "You're all caught up."}
            </p>
          </div>
          {user && (
            <button
              type="button"
              onClick={markEverything}
              disabled={unreadCount === 0 || markingAll || loading}
              className="ui-btn ui-btn-ghost"
            >
              <Check className="h-4 w-4" />
              {markingAll ? "Updating..." : "Mark all as read"}
            </button>
          )}
        </header>

        {actionError && (
          <p role="alert" className="ui-card mt-6 text-sm text-accent-dark">
            {actionError}
          </p>
        )}

        {!user ? (
          <div className="ui-card mt-6">
            <EmptySection
              imageSrc={assets.student}
              title="Sign in to see updates"
              description="Course announcements and instructor replies appear here."
              actionLabel="Sign in"
              onAction={() => goToLogin()}
            />
          </div>
        ) : loading ? (
          <Loading label="Loading notifications..." compact />
        ) : notifications.length === 0 ? (
          <div className="ui-card mt-6">
            <EmptySection
              imageSrc={assets.cat_pana}
              title="No notifications yet"
              description="Enroll in a course to hear about lessons, quizzes and certificates."
              actionLabel="Browse courses"
              onAction={() => navigate("/course-list")}
            />
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            {notifications.map((notification) => {
              const target = notificationTarget(notification);
              return (
                <article
                  key={notification.notificationId}
                  className={`ui-card flex flex-wrap items-start gap-4 ${
                    notification.read ? "opacity-75" : "border-ink bg-card"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-2 h-2.5 w-2.5 shrink-0 border border-ink ${
                      notification.read ? "bg-transparent" : "bg-accent"
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="ui-badge">
                        {typeLabel(notification.type)}
                      </span>
                      {notification.read && (
                        <span className="mono text-[11px] uppercase tracking-[0.08em] text-slate-500">
                          Read
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 font-display text-lg font-semibold text-ink">
                      {notification.title}
                    </h2>
                    {notification.message && (
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">
                        {notification.message}
                      </p>
                    )}
                    <p className="mono mt-2 text-xs uppercase tracking-[0.08em] text-slate-500">
                      {formatTimestamp(notification.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {target && (
                      <Link
                        to={target}
                        className="inline-flex items-center gap-1 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-accent underline underline-offset-4"
                      >
                        Open <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                    {safeHttpUrl(notification.data?.joinUrl) && (
                      <a
                        href={safeHttpUrl(notification.data.joinUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-ink underline underline-offset-4"
                      >
                        Join class <ArrowRight className="h-3.5 w-3.5" />
                      </a>
                    )}
                    {!notification.read && (
                      <button
                        type="button"
                        onClick={() => markOne(notification)}
                        disabled={busyId === notification.notificationId}
                        className="ui-btn ui-btn-soft px-3 py-1.5 text-xs disabled:opacity-60"
                      >
                        {busyId === notification.notificationId
                          ? "Updating..."
                          : "Mark as read"}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
      <Footer />
    </>
  );
}

export default NotificationsPage;
