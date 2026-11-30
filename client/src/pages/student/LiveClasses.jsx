import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useAuth } from "../../context/AuthContext";
import { useEnrollments } from "../../context/EnrollmentContext";
import {
  formatSessionDate,
  getLiveSessions,
  isSessionUpcoming,
  sessionProviderLabel,
  sessionVenue,
  sortLiveSessions,
} from "../../utils/courseHelpers";
import { ArrowRight, Calendar, Video } from "../../components/common/Icons";
import Footer from "../../components/students/Footer";
import EmptySection from "../../components/common/EmptySection";
import Loading from "../../components/students/Loading";
import useAuthNavigation from "../../hooks/useAuthNavigation";
import { assets } from "../../assets/assets";

const filters = [
  { id: "upcoming", label: "Upcoming" },
  { id: "past", label: "Past" },
  { id: "all", label: "All" },
];

function LiveClasses() {
  const navigate = useNavigate();
  const { userData } = useAuth();
  const { enrolledCourses, loading } = useEnrollments();
  const [filter, setFilter] = useState("upcoming");
  const { goToLogin } = useAuthNavigation();

  const sessions = useMemo(() => {
    const rows = [];
    (enrolledCourses || []).forEach((course) => {
      getLiveSessions(course).forEach((session) => {
        rows.push({
          ...session,
          courseId: course._id,
          courseTitle: course.courseTitle,
          venue: sessionVenue(session, course),
        });
      });
    });
    return sortLiveSessions(rows);
  }, [enrolledCourses]);

  const visible = sessions.filter((session) => {
    if (filter === "all") return true;
    return filter === "upcoming" ? isSessionUpcoming(session) : !isSessionUpcoming(session);
  });

  const upcomingCount = sessions.filter(isSessionUpcoming).length;

  return (
    <>
      <div className="paper-grid min-h-[70vh] border-b border-line px-4 pb-16 pt-12 sm:px-8 md:px-16 lg:px-20">
        <div className="mx-auto max-w-[1500px]">
          <header className="flex flex-wrap items-end justify-between gap-6 border-b border-ink/20 pb-7">
            <div className="max-w-2xl">
              <p className="eyebrow">Account / Live classes</p>
              <h1 className="display mt-4 text-4xl font-semibold leading-tight text-ink md:text-6xl">
                Your live classroom.
              </h1>
              <p className="mt-4 text-sm leading-relaxed text-slate-600 md:text-base">
                Every scheduled session from the courses you are enrolled in, in one place.
                Zoom and Google Meet links appear here before each class; in-person sessions show the venue.
              </p>
            </div>
            <Link to="/course-list" className="ui-btn ui-btn-ghost">
              Browse courses <ArrowRight className="h-4 w-4" />
            </Link>
          </header>

          {!userData ? (
            <div className="mx-auto mt-12 max-w-xl">
              <EmptySection
                imageSrc={assets.cat_pana}
                title="Sign in to see your schedule"
                description="Your live classes are linked to your learning account."
                actionLabel="Sign in"
                onAction={() => goToLogin()}
              />
            </div>
          ) : loading ? (
            <Loading label="Loading your schedule..." compact />
          ) : (
            <>
              <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter sessions">
                  {filters.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setFilter(item.id)}
                      aria-pressed={filter === item.id}
                      className={`border px-3 py-2 font-mono text-xs uppercase tracking-[0.08em] transition-colors ${
                        filter === item.id
                          ? "border-ink bg-lime text-ink"
                          : "border-ink/20 bg-card text-slate-600 hover:border-ink hover:text-ink"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <p className="mono text-xs uppercase tracking-[0.08em] text-slate-500">
                  {upcomingCount} upcoming · {sessions.length} total
                </p>
              </div>

              <div data-stagger className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {visible.map((session) => {
                  const upcoming = isSessionUpcoming(session);
                  return (
                    <article
                      key={`${session.courseId}-${session.sessionId}`}
                      data-reveal
                      className="reveal flex flex-col border border-ink bg-card p-5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span
                          className={`ui-badge ${
                            upcoming ? "bg-lime text-ink" : "text-slate-500"
                          }`}
                        >
                          {upcoming ? "Upcoming" : "Finished"}
                        </span>
                        <span className="mono text-xs uppercase tracking-[0.08em] text-slate-500">
                          {sessionProviderLabel(session.provider)}
                        </span>
                      </div>
                      <h2 className="display mt-4 text-xl font-semibold text-ink">
                        {session.title}
                      </h2>
                      <Link
                        to={`/player/${session.courseId}`}
                        className="link-underline mt-1 w-fit font-mono text-xs uppercase tracking-[0.08em] text-accent"
                      >
                        {session.courseTitle}
                      </Link>
                      <p className="mono mt-4 flex items-center gap-1.5 text-xs uppercase tracking-[0.06em] text-slate-500">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatSessionDate(session.startsAt, session.timezone)}
                      </p>
                      <p className="mt-3 text-sm leading-relaxed text-slate-600">
                        {session.description || "Live session with your educator."}
                      </p>
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                        <p className="mono text-xs uppercase tracking-[0.08em] text-slate-500">
                          {session.durationMinutes} min
                          {session.host ? ` · ${session.host}` : ""}
                        </p>
                        {session.provider === "offline" ? (
                          <span className="mono text-xs uppercase tracking-[0.08em] text-ink">
                            {session.venue || "Venue to be announced"}
                          </span>
                        ) : session.joinUrl ? (
                          <a
                            href={session.joinUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ui-btn ui-btn-primary px-3 py-2 text-xs"
                          >
                            <Video className="h-3.5 w-3.5" />
                            Join
                          </a>
                        ) : (
                          <span className="mono text-xs uppercase tracking-[0.08em] text-slate-500">
                            Link pending
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {visible.length === 0 && (
                <div className="mx-auto mt-12 max-w-xl">
                  <EmptySection
                    imageSrc={assets.cat_pana}
                    title="No sessions here yet"
                    description={
                      filter === "upcoming"
                        ? "You have no upcoming live classes. Check past sessions or explore new courses."
                        : "There are no sessions to show for this filter."
                    }
                    actionLabel="Explore courses"
                    onAction={() => navigate("/course-list")}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>
      <Footer />
    </>
  );
}

export default LiveClasses;
