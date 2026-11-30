import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";

import { useAuth } from "../../context/AuthContext";
import Loading from "../../components/students/Loading";
import ErrorState from "../../components/common/ErrorState";
import EmptySection from "../../components/common/EmptySection";
import { ArrowRight } from "../../components/common/Icons";

const percent = (value) => `${Number(value) || 0}%`;

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
};

const shortId = (value) => {
  const id = String(value || "—");
  return id.length > 10 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id;
};

function QuizPerformance() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { apiRequest, isEducator, loading: authLoading } = useAuth();

  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [announcement, setAnnouncement] = useState({ title: "", message: "" });
  const [announcementBusy, setAnnouncementBusy] = useState(false);
  const [announcementError, setAnnouncementError] = useState("");
  const [announcementNotice, setAnnouncementNotice] = useState("");

  const load = useCallback(async () => {
    setError(null);
    try {
      const response = await apiRequest(`/api/educator/courses/${id}/quiz-performance`);
      setData(response?.data || {});
    } catch (requestError) {
      setError(requestError.message || "Could not load quiz performance.");
    }
  }, [apiRequest, id]);

  useEffect(() => {
    if (isEducator) load();
  }, [isEducator, load, reloadKey]);

  const submitAnnouncement = async (event) => {
    event.preventDefault();
    const title = announcement.title.trim();
    const message = announcement.message.trim();
    if (title.length < 3 || message.length < 5) {
      setAnnouncementError("Add a title (3+ characters) and a message (5+ characters).");
      return;
    }

    setAnnouncementBusy(true);
    setAnnouncementError("");
    setAnnouncementNotice("");
    try {
      const response = await apiRequest(`/api/educator/courses/${id}/announcements`, {
        method: "POST",
        data: { title, message },
      });
      const recipients = response?.data?.recipients ?? 0;
      setAnnouncementNotice(
        response?.message || `Announcement sent to ${recipients} learner(s)`
      );
      setAnnouncement({ title: "", message: "" });
      toast.success(response?.message || "Announcement sent");
    } catch (requestError) {
      setAnnouncementError(requestError.message || "Could not send the announcement.");
    } finally {
      setAnnouncementBusy(false);
    }
  };

  if (authLoading) return <Loading label="Checking your account..." />;

  if (!isEducator) {
    return (
      <div className="ui-page">
        <div className="max-w-xl">
          <ErrorState
            title="Educator access required"
            message="Only the course instructor can view quiz performance."
            backTo="/"
            backLabel="Back to site"
          />
        </div>
      </div>
    );
  }

  const perLesson = Array.isArray(data?.perLesson) ? data.perLesson : [];
  const recentAttempts = Array.isArray(data?.recentAttempts) ? data.recentAttempts : [];
  const cards = [
    { label: "Total attempts", value: data?.totalAttempts ?? 0 },
    { label: "Unique students", value: data?.uniqueStudents ?? 0 },
    { label: "Average score", value: percent(data?.averagePercentage) },
    { label: "Pass rate", value: percent(data?.passRate) },
  ];

  return (
    <div className="ui-page">
      <header className="flex flex-wrap items-end justify-between gap-5 border-b border-ink/20 pb-6">
        <div>
          <p className="eyebrow">Studio / Analytics</p>
          <h1 className="display mt-2 text-4xl font-semibold text-ink md:text-5xl">
            Quiz performance
          </h1>
          <p className="mt-3 text-sm text-slate-600">
            {data?.courseTitle
              ? `Results for “${data.courseTitle}”.`
              : "See how learners are doing on lesson quizzes."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/educator/courses/${id}/edit`} className="ui-btn ui-btn-ghost">
            Edit course
          </Link>
          <button
            type="button"
            onClick={() => setReloadKey((value) => value + 1)}
            className="ui-btn ui-btn-soft"
          >
            Refresh <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {error ? (
        <div className="mt-6">
          <ErrorState
            title="Could not load quiz results"
            message={error}
            onRetry={() => setReloadKey((value) => value + 1)}
            backTo="/educator/my-courses"
            backLabel="My courses"
          />
        </div>
      ) : !data ? (
        <div className="mt-6">
          <Loading label="Loading quiz results..." compact />
        </div>
      ) : (
        <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
          <div className="space-y-5">
            <section aria-label="Quiz summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {cards.map((card) => (
                <div key={card.label} className="ui-card">
                  <p className="eyebrow">{card.label}</p>
                  <p className="display mt-3 text-3xl font-semibold text-ink">{card.value}</p>
                </div>
              ))}
            </section>

            <section className="ui-card overflow-hidden p-0">
              <div className="border-b border-slate-200 p-5">
                <h2 className="ui-section-title">By lesson</h2>
                <p className="ui-subtitle">Attempts and pass rates for each quiz.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="ui-table min-w-[640px]">
                  <thead className="border-b border-slate-200 bg-slate-50">
                    <tr>
                      <th className="ui-th">Lesson</th>
                      <th className="ui-th text-center">Attempts</th>
                      <th className="ui-th text-center">Students</th>
                      <th className="ui-th text-center">Average</th>
                      <th className="ui-th text-center">Pass rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {perLesson.length === 0 ? (
                      <tr>
                        <td colSpan="5" className="p-0">
                          <EmptySection
                            title="No lesson quizzes yet"
                            description="Add a quiz to a lesson and results will appear here."
                            size="sm"
                          />
                        </td>
                      </tr>
                    ) : (
                      perLesson.map((lesson) => (
                        <tr key={lesson.lectureId} className="hover:bg-slate-50/70">
                          <td className="ui-td font-medium text-ink">
                            {lesson.lectureTitle || "Untitled lesson"}
                          </td>
                          <td className="ui-td text-center">{lesson.attempts ?? 0}</td>
                          <td className="ui-td text-center">{lesson.uniqueStudents ?? 0}</td>
                          <td className="ui-td text-center">{percent(lesson.averagePercentage)}</td>
                          <td className="ui-td text-center">
                            <span className="ui-badge bg-lime text-ink">
                              {percent(lesson.passRate)}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="ui-card overflow-hidden p-0">
              <div className="border-b border-slate-200 p-5">
                <h2 className="ui-section-title">Recent attempts</h2>
                <p className="ui-subtitle">The latest 50 quiz submissions.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="ui-table min-w-[720px]">
                  <thead className="border-b border-slate-200 bg-slate-50">
                    <tr>
                      <th className="ui-th">Lesson</th>
                      <th className="ui-th">Student</th>
                      <th className="ui-th text-center">Attempt</th>
                      <th className="ui-th text-center">Score</th>
                      <th className="ui-th text-center">Result</th>
                      <th className="ui-th text-right">Submitted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentAttempts.length === 0 ? (
                      <tr>
                        <td colSpan="6" className="p-0">
                          <EmptySection
                            title="No attempts yet"
                            description="Once learners submit a quiz, their latest attempts show up here."
                            size="sm"
                          />
                        </td>
                      </tr>
                    ) : (
                      recentAttempts.map((attempt) => (
                        <tr key={attempt.attemptId || attempt._id} className="hover:bg-slate-50/70">
                          <td className="ui-td font-medium text-ink">
                            {attempt.lectureTitle || "Untitled lesson"}
                          </td>
                          <td className="ui-td mono text-xs">{shortId(attempt.userId)}</td>
                          <td className="ui-td text-center">{attempt.attemptNumber ?? 1}</td>
                          <td className="ui-td text-center">{percent(attempt.percentage)}</td>
                          <td className="ui-td text-center">
                            <span
                              className={`ui-badge ${
                                attempt.passed
                                  ? "border-ink bg-lime text-ink"
                                  : "border-ink/20 bg-canvas text-slate-600"
                              }`}
                            >
                              {attempt.passed ? "Passed" : "Not passed"}
                            </span>
                          </td>
                          <td className="ui-td text-right text-xs text-slate-500">
                            {formatDate(attempt.submittedAt)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <aside className="space-y-5">
            <section className="ui-card">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="ui-section-title">Announce a result</h2>
                  <p className="ui-subtitle">
                    Notify enrolled learners about quiz results or a study nudge.
                  </p>
                </div>
              </div>

              <form onSubmit={submitAnnouncement} className="mt-4 space-y-3">
                <div>
                  <label htmlFor="announcement-title" className="ui-label">
                    Title
                  </label>
                  <input
                    id="announcement-title"
                    value={announcement.title}
                    onChange={(event) =>
                      setAnnouncement((previous) => ({
                        ...previous,
                        title: event.target.value,
                      }))
                    }
                    placeholder="Quiz results are in"
                    className="ui-input"
                  />
                </div>
                <div>
                  <label htmlFor="announcement-message" className="ui-label">
                    Message
                  </label>
                  <textarea
                    id="announcement-message"
                    rows={5}
                    value={announcement.message}
                    onChange={(event) =>
                      setAnnouncement((previous) => ({
                        ...previous,
                        message: event.target.value,
                      }))
                    }
                    placeholder="Review lesson 3 before the next quiz opens."
                    className="ui-input min-h-[110px] resize-y"
                  />
                </div>

                {announcementError && (
                  <p className="border border-accent bg-ember-50 px-3 py-2 text-xs text-ink" role="alert">
                    {announcementError}
                  </p>
                )}
                {announcementNotice && !announcementError && (
                  <p className="border border-ink/20 bg-lime px-3 py-2 text-xs text-ink" role="status">
                    {announcementNotice}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={announcementBusy}
                  className="ui-btn ui-btn-primary w-full"
                >
                  {announcementBusy ? "Sending..." : "Send announcement"}
                </button>
              </form>
            </section>

            <section className="ui-card">
              <h2 className="ui-section-title">Quick links</h2>
              <div className="mt-3 grid gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/educator/courses/${id}/edit`)}
                  className="ui-btn ui-btn-ghost w-full justify-start"
                >
                  Edit quiz questions <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <Link to="/educator/my-courses" className="ui-btn ui-btn-ghost w-full justify-start">
                  Back to my courses <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}

export default QuizPerformance;
