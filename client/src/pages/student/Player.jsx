import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import humanizeDuration from "humanize-duration";
import { Line } from "rc-progress";
import { toast } from "react-toastify";

import { useAuth } from "../../context/AuthContext";
import { useEnrollments } from "../../context/EnrollmentContext";
import { useCourseProgress } from "../../hooks/useCourseProgress";
import {
  calculateChapterTime,
  formatSessionDate,
  getLiveSessions,
  getOrderedLessons,
  isSessionUpcoming,
  sortLiveSessions,
} from "../../utils/courseHelpers";
import { formatVideoTime } from "../../utils/VideoHelpers";

import Loading from "../../components/students/Loading";
import ErrorState from "../../components/common/ErrorState";
import Footer from "../../components/students/Footer";
import Rating from "../../components/students/Rating";
import VideoPlayer from "../../components/common/VideoPlayer";
import CourseQuiz from "../../components/students/CourseQuiz";
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Lock,
  Video,
} from "../../components/common/Icons";

const notesKey = (courseId, lectureId) =>
  `growgar.notes.${courseId || "course"}.${lectureId || "lesson"}`;

const readNote = (courseId, lectureId) => {
  try {
    return localStorage.getItem(notesKey(courseId, lectureId)) || "";
  } catch {
    return "";
  }
};

const writeNote = (courseId, lectureId, value) => {
  try {
    localStorage.setItem(notesKey(courseId, lectureId), value);
  } catch {
    // Private browsing can block storage; notes still work for this session.
  }
};

const formatFileSize = (bytes) => {
  const size = Number(bytes) || 0;
  if (!size) return "";
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

const findEntry = (progress, lectureId) =>
  (progress?.lessonProgress || []).find(
    (entry) => String(entry?.lectureId) === String(lectureId)
  );

// Matches the server's rule: watching a lesson never counts as passing it.
// Only a passed lesson quiz unlocks the next lesson.
const hasPassed = (progress, lectureId) =>
  Boolean(findEntry(progress, lectureId)?.quizPassed);

const lessonStatusLabel = ({ locked, passed, watched, hasQuiz }) => {
  if (locked) return "Locked";
  if (passed) return "Passed";
  if (watched) return hasQuiz ? "Quiz ready" : "Complete";
  return "Not started";
};

function Player() {
  const { id } = useParams();
  const { apiRequest, userData, isAdmin, isInstructor } = useAuth();
  const { enrolledCourses, loading: enrollmentsLoading } = useEnrollments();

  const [courseState, setCourseState] = useState({
    data: null,
    loading: true,
    error: null,
  });
  const [accessState, setAccessState] = useState({
    data: null,
    loading: false,
    error: null,
  });
  const [activeLectureId, setActiveLectureId] = useState(null);
  const [accessReload, setAccessReload] = useState(0);
  const [courseReload, setCourseReload] = useState(0);
  const [openSections, setOpenSections] = useState(() => new Set([0]));
  const [busyLesson, setBusyLesson] = useState(false);
  const [busyCourse, setBusyCourse] = useState(false);
  const [note, setNote] = useState("");
  const [resumeNotice, setResumeNotice] = useState(0);
  const [rating, setRating] = useState(0);

  const playbackRef = useRef({ positionSeconds: 0, durationSeconds: 0, percentWatched: 0 });
  const initializedRef = useRef(false);
  const noteOwnerRef = useRef("");

  const {
    courseProgress,
    progressSummary,
    loading: progressLoading,
    error: progressError,
    fetchProgress,
    getLessonAccess,
    savePosition,
    markLectureCompleted,
    completeCourse,
    submitLessonQuiz,
    fetchQuizHistory,
  } = useCourseProgress(id);

  // The catalog endpoint strips quiz answers and protected download URLs; the
  // lesson-access endpoint is the only source for those per-lesson details.
  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;
    setCourseState({ data: null, loading: true, error: null });

    const loadCourse = async () => {
      try {
        const response = await apiRequest(`/api/courses/${id}`);
        const course = response?.data?.course;
        if (!course) throw new Error("This course is not available.");
        if (!cancelled) setCourseState({ data: course, loading: false, error: null });
      } catch (error) {
        if (!cancelled) {
          setCourseState({
            data: null,
            loading: false,
            error: error?.message || "Could not load this course.",
          });
        }
      }
    };

    loadCourse();
    return () => {
      cancelled = true;
    };
  }, [apiRequest, courseReload, id]);

  useEffect(() => {
    if (userData) fetchProgress();
  }, [fetchProgress, userData]);

  // A route change to another course must not reuse the previous selection.
  useEffect(() => {
    initializedRef.current = false;
    setActiveLectureId(null);
    setOpenSections(new Set([0]));
  }, [id]);

  useEffect(() => {
    const ownRating = (courseState.data?.courseRatings || []).find(
      (item) => String(item.userId) === String(userData?._id)
    );
    setRating(Number(ownRating?.rating) || 0);
  }, [courseState.data, userData?._id]);

  const lessons = useMemo(
    () => getOrderedLessons(courseState.data),
    [courseState.data]
  );
  const liveSessions = useMemo(
    () => sortLiveSessions(getLiveSessions(courseState.data)),
    [courseState.data]
  );

  const selectLesson = useCallback((lesson) => {
    if (!lesson?.lectureId) return;
    playbackRef.current = { positionSeconds: 0, durationSeconds: 0, percentWatched: 0 };
    setResumeNotice(0);
    setActiveLectureId(String(lesson.lectureId));
    setOpenSections((previous) => new Set(previous).add(lesson.chapterIndex || 0));
  }, []);

  // Resume the last accessed lesson once progress arrives; otherwise pick the
  // first lesson the learner is allowed to start.
  useEffect(() => {
    if (
      initializedRef.current ||
      !lessons.length ||
      progressLoading ||
      !userData
    ) {
      return;
    }
    initializedRef.current = true;

    const lastId = courseProgress?.lastAccessedLessonId;
    let candidate = lessons.find(
      (lesson) => String(lesson.lectureId) === String(lastId)
    );
    if (!candidate) {
      candidate = lessons.find(
        (lesson, index) =>
          !hasPassed(courseProgress, lesson.lectureId) &&
          (index === 0 || hasPassed(courseProgress, lessons[index - 1]?.lectureId))
      );
    }
    selectLesson(candidate || lessons[0]);
  }, [courseProgress, lessons, progressLoading, selectLesson, userData]);

  useEffect(() => {
    if (!activeLectureId) return undefined;
    let cancelled = false;

    setAccessState({ data: null, loading: true, error: null });
    getLessonAccess(activeLectureId)
      .then((data) => {
        if (cancelled) return;
        if (!data) throw new Error("Lesson access could not be verified.");
        setAccessState({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (cancelled) return;
        setAccessState({
          data: null,
          loading: false,
          error: error?.message || "This lesson could not be opened.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [accessReload, activeLectureId, getLessonAccess]);

  // Loading a note for a new lesson must not overwrite that lesson with the
  // previous lesson's text, so saves are deferred until the key matches.
  useEffect(() => {
    if (!activeLectureId) return;
    noteOwnerRef.current = `${id}:${activeLectureId}`;
    setNote(readNote(id, activeLectureId));
  }, [activeLectureId, id]);

  useEffect(() => {
    if (!activeLectureId || noteOwnerRef.current !== `${id}:${activeLectureId}`) {
      return undefined;
    }
    const timer = window.setTimeout(
      () => writeNote(id, activeLectureId, note),
      300
    );
    return () => window.clearTimeout(timer);
  }, [activeLectureId, id, note]);

  const toggleSection = (index) => {
    setOpenSections((previous) => {
      const next = new Set(previous);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const handleSavePosition = useCallback(
    (info) => {
      playbackRef.current = {
        positionSeconds: Number(info.positionSeconds) || 0,
        durationSeconds: Number(info.durationSeconds) || 0,
        percentWatched: Number(info.percentWatched) || 0,
      };
      if (activeLectureId) savePosition(activeLectureId, info);
    },
    [activeLectureId, savePosition]
  );

  const handleMarkComplete = async () => {
    if (!activeLectureId || busyLesson) return;
    setBusyLesson(true);
    try {
      const result = await markLectureCompleted(activeLectureId, playbackRef.current);
      if (result) setAccessReload((previous) => previous + 1);
    } finally {
      setBusyLesson(false);
    }
  };

  const handleCompleteCourse = async () => {
    if (busyCourse) return;
    setBusyCourse(true);
    try {
      await completeCourse();
    } finally {
      setBusyCourse(false);
    }
  };

  const handleQuizSubmit = useCallback(
    (answers, meta = {}) =>
      submitLessonQuiz(activeLectureId, answers, {
        durationSeconds: meta.durationSeconds || playbackRef.current.positionSeconds,
      }),
    [activeLectureId, submitLessonQuiz]
  );

  const handleFetchQuizHistory = useCallback(
    () => fetchQuizHistory(activeLectureId),
    [activeLectureId, fetchQuizHistory]
  );

  const handleRate = async (value) => {
    const previous = rating;
    setRating(value);
    try {
      await apiRequest(`/api/user/add-rating`, {
        method: "post",
        data: { courseId: id, rating: value },
      });
    } catch (error) {
      setRating(previous);
      toast.error(error?.message || "Your rating could not be saved.");
    }
  };

  const isEnrolled = enrolledCourses.some(
    (course) => String(course._id) === String(id)
  );
  const educatorId =
    typeof courseState.data?.educator === "object"
      ? courseState.data?.educator?._id
      : courseState.data?.educator;
  // Course owners and admins keep management/preview access without being
  // enrolled. The server enforces the same rule on every lesson request.
  const canManageCourse =
    Boolean(userData) &&
    (isAdmin ||
      (isInstructor &&
        Boolean(educatorId) &&
        String(educatorId) === String(userData?._id)));

  if (courseState.loading || progressLoading) {
    return <Loading label="Opening classroom..." />;
  }

  if (courseState.error || !courseState.data) {
    return (
      <>
        <div className="ui-page">
          <ErrorState
            title="Could not open this classroom"
            message={courseState.error || "This course is not available."}
            onRetry={() => {
              initializedRef.current = false;
              setCourseReload((previous) => previous + 1);
            }}
            backTo="/my-enrollments"
            backLabel="My enrollments"
          />
        </div>
        <Footer />
      </>
    );
  }

  if (!enrollmentsLoading && userData && !isEnrolled && !canManageCourse) {
    return (
      <>
        <div className="ui-page">
          <ErrorState
            title="Enroll to start learning"
            message={
              isInstructor
                ? "Only the course educator or an admin can preview this classroom."
                : "This classroom unlocks after an admin approves your payment."
            }
            backTo={`/course/${id}`}
            backLabel="View course"
          />
        </div>
        <Footer />
      </>
    );
  }

  const courseData = courseState.data;
  const access = accessState.data;
  const activeIndex = lessons.findIndex(
    (lesson) => String(lesson.lectureId) === String(activeLectureId)
  );
  const activeLesson = activeIndex >= 0 ? lessons[activeIndex] : null;
  const previousLesson = activeIndex > 0 ? lessons[activeIndex - 1] : null;
  const nextLesson =
    activeIndex >= 0 && activeIndex < lessons.length - 1
      ? lessons[activeIndex + 1]
      : null;
  // The next lesson opens only after this lesson's quiz has been passed.
  const nextUnlocked =
    !nextLesson ||
    (Boolean(nextLesson.hasQuiz) &&
      hasPassed(courseProgress, activeLesson?.lectureId));

  const locked = Boolean(access?.locked);
  const missingQuiz = Boolean(access?.missingQuiz);
  const allowed = Boolean(access?.allowed);
  const watched =
    Boolean(findEntry(courseProgress, activeLectureId)?.watched) ||
    Boolean(access?.progress?.watched);
  const passed =
    hasPassed(courseProgress, activeLectureId) || Boolean(access?.completed);
  const hasQuiz = Boolean(access?.hasQuiz ?? activeLesson?.hasQuiz);
  const percent = Number(progressSummary?.progressPercent) || 0;
  const completedCount = Number(progressSummary?.completedLectures) || 0;
  const totalCount = Number(progressSummary?.totalLectures) || lessons.length;
  const courseCompleted = Boolean(courseProgress?.completed);
  const completionEligible = Boolean(
    progressSummary?.eligibleForCompletion ||
      progressSummary?.completionReadiness?.eligible
  );
  const completionReason =
    progressSummary?.completionReadiness?.reason || "";
  const certificateId = courseProgress?.certificateId;

  const denied = accessState.error || (access && (!allowed || locked));
  const deniedTitle = accessState.error
    ? "Could not open this lesson"
    : missingQuiz
      ? "Quiz not ready yet"
      : locked
        ? "Finish the previous quiz first"
        : "This lesson is protected";
  const deniedMessage = accessState.error
    ? accessState.error
    : missingQuiz
      ? "Your educator needs to add a quiz to this lesson before it can open."
      : locked
        ? "This lesson unlocks when you pass the quiz for the previous lesson."
        : "Enroll in this course to watch this lesson and use its downloads.";

  return (
    <>
      <div className="paper-grid min-h-[70vh] border-b border-line px-4 py-10 sm:px-8 md:px-16 lg:px-20">
        <div className="mx-auto max-w-[1500px]">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink/20 pb-5">
            <div>
              <p className="eyebrow">Classroom / {courseData.courseTitle}</p>
              <h1 className="display mt-2 text-3xl font-semibold text-ink md:text-4xl">
                One lesson at a time.
              </h1>
            </div>
            <Link
              to={`/course/${id}`}
              className="link-underline font-mono text-xs uppercase tracking-[0.08em] text-slate-600 hover:text-ink"
            >
              Course details <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(320px,.65fr)]">
            <main className="min-w-0">
              <section className="border border-ink bg-card">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line p-5">
                  <div className="min-w-0">
                    <p className="font-mono text-xs uppercase tracking-[0.08em] text-accent">
                      {activeLesson
                        ? `Chapter ${activeLesson.chapterIndex + 1} · Lesson ${activeLesson.lectureIndex + 1}`
                        : "Your lesson"}
                    </p>
                    <h2 className="display mt-1 text-2xl font-semibold text-ink">
                      {access?.lectureTitle ||
                        activeLesson?.lectureTitle ||
                        (lessons.length ? "Select a lesson" : "No lessons yet")}
                    </h2>
                  </div>
                  {activeLesson && (
                    <span
                      className={`ui-badge ${
                        locked
                          ? ""
                          : passed
                            ? "bg-lime text-ink"
                            : "bg-canvas"
                      }`}
                    >
                      {lessonStatusLabel({ locked, passed, watched, hasQuiz })}
                    </span>
                  )}
                </div>

                <div className="p-5">
                  {lessons.length === 0 ? (
                    <ErrorState
                      title="No lessons published yet"
                      message="This course does not have any lessons to play. Check back soon."
                      backTo={`/course/${id}`}
                      backLabel="Course details"
                    />
                  ) : !activeLesson ? (
                    <Loading label="Choosing your lesson..." compact />
                  ) : accessState.loading || !access ? (
                    <Loading label="Checking lesson access..." compact />
                  ) : denied ? (
                    <ErrorState
                      title={deniedTitle}
                      message={deniedMessage}
                      onRetry={() => setAccessReload((previous) => previous + 1)}
                      backTo={`/course/${id}`}
                      backLabel="Course details"
                    />
                  ) : (
                    <>
                      <VideoPlayer
                        inline
                        lecture={{
                          ...activeLesson,
                          lectureUrl: access.lectureUrl,
                          lectureTitle:
                            access.lectureTitle || activeLesson.lectureTitle,
                          lectureDuration:
                            access.lectureDuration ?? activeLesson.lectureDuration,
                          videoSource: activeLesson.videoSource,
                        }}
                        resumeSeconds={Number(access.resumeSeconds) || 0}
                        onResume={(seconds) => setResumeNotice(seconds)}
                        onSavePosition={handleSavePosition}
                      />

                      {resumeNotice > 0 && !watched && (
                        <p className="mono mt-2 text-xs uppercase tracking-[0.08em] text-slate-500">
                          Resuming from {formatVideoTime(resumeNotice)}
                        </p>
                      )}

                      {access.lectureDescription && (
                        <p className="mt-4 text-sm leading-relaxed text-slate-600">
                          {access.lectureDescription}
                        </p>
                      )}

                      {access.resources?.length > 0 && (
                        <div className="mt-5 border-t border-line pt-4">
                          <p className="eyebrow">Lesson resources</p>
                          <ul className="mt-2 space-y-2">
                            {access.resources.map((resource, index) => (
                              <li key={resource.resourceId || index}>
                                <a
                                  href={resource.url}
                                  download
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="link-underline inline-flex flex-wrap items-center gap-2 text-sm font-medium text-accent"
                                >
                                  <Video className="h-4 w-4" />
                                  {resource.title || "Download resource"}
                                  {resource.sizeBytes ? (
                                    <span className="mono text-xs font-normal uppercase tracking-[0.06em] text-slate-500">
                                      {formatFileSize(resource.sizeBytes)}
                                    </span>
                                  ) : null}
                                </a>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="mt-5 border-t border-line pt-5">
                        {!watched && (
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="text-sm text-slate-600">
                              Finished watching? Mark this lesson complete to
                              reveal its quiz.
                            </p>
                            <button
                              type="button"
                              onClick={handleMarkComplete}
                              disabled={busyLesson}
                              aria-busy={busyLesson}
                              className="ui-btn ui-btn-primary"
                            >
                              <Check className="h-4 w-4" />
                              {busyLesson ? "Saving..." : "Mark as complete"}
                            </button>
                          </div>
                        )}

                        {watched && !passed && hasQuiz && (
                          <CourseQuiz
                            courseId={id}
                            lesson={{
                              ...activeLesson,
                              quiz: access.quiz || [],
                              quizSettings: access.quizSettings,
                            }}
                            progress={courseProgress}
                            quizSettings={access.quizSettings}
                            onSubmit={handleQuizSubmit}
                            onFetchHistory={handleFetchQuizHistory}
                            onNext={() => selectLesson(nextLesson)}
                            hasNext={Boolean(nextLesson)}
                            nextUnlocked={nextUnlocked}
                          />
                        )}

                        {watched && !passed && !hasQuiz && (
                          <p className="border border-ink/20 bg-canvas p-4 text-sm text-slate-600">
                            This lesson has no quiz yet. Your educator needs to
                            add one before the next lesson can unlock.
                          </p>
                        )}

                        {passed && (
                          <div className="border border-ink bg-lime p-4">
                            <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                              <Check className="h-4 w-4" /> Lesson passed
                            </p>
                            <div className="mt-3 flex flex-wrap items-center gap-3">
                              {nextLesson && nextUnlocked ? (
                                <button
                                  type="button"
                                  onClick={() => selectLesson(nextLesson)}
                                  className="ui-btn ui-btn-primary"
                                >
                                  Start next lesson{" "}
                                  <ArrowRight className="h-4 w-4" />
                                </button>
                              ) : nextLesson ? (
                                <span className="inline-flex items-center gap-2 border border-ink/25 bg-card px-3 py-2 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-slate-600">
                                  <Lock className="h-3.5 w-3.5" /> Next lesson
                                  needs a quiz
                                </span>
                              ) : courseCompleted ? (
                                <span className="inline-flex items-center gap-2 border border-ink bg-card px-3 py-2 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-ink">
                                  <Check className="h-3.5 w-3.5" /> Course
                                  complete
                                </span>
                              ) : completionEligible ? (
                                <button
                                  type="button"
                                  onClick={handleCompleteCourse}
                                  disabled={busyCourse}
                                  aria-busy={busyCourse}
                                  className="ui-btn ui-btn-primary"
                                >
                                  <Check className="h-4 w-4" />
                                  {busyCourse
                                    ? "Completing..."
                                    : "Mark course complete"}
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-2 border border-ink/25 bg-card px-3 py-2 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-slate-600">
                                  <Lock className="h-3.5 w-3.5" /> All lessons
                                  passed
                                </span>
                              )}
                              {courseCompleted && certificateId && (
                                <Link
                                  to={`/certificate/${certificateId}`}
                                  className="link-underline font-mono text-xs font-semibold uppercase tracking-[0.08em] text-ink"
                                >
                                  View certificate{" "}
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </Link>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="mt-5 border-t border-line pt-5">
                        <label
                          className="ui-label"
                          htmlFor={`notes-${activeLectureId}`}
                        >
                          Personal notes
                        </label>
                        <textarea
                          id={`notes-${activeLectureId}`}
                          value={note}
                          onChange={(event) => setNote(event.target.value)}
                          rows={4}
                          placeholder="Jot down what matters — saved privately in this browser."
                          className="ui-input resize-y"
                        />
                        <p className="mono mt-1 text-xs uppercase tracking-[0.08em] text-slate-500">
                          Saved on this device
                        </p>
                      </div>

                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                        <button
                          type="button"
                          onClick={() => selectLesson(previousLesson)}
                          disabled={!previousLesson}
                          className="ui-btn ui-btn-ghost"
                        >
                          Previous lesson
                        </button>
                        <button
                          type="button"
                          onClick={() => selectLesson(nextLesson)}
                          disabled={!nextLesson || !nextUnlocked}
                          title={
                            nextLesson && !nextUnlocked
                              ? "Pass the previous quiz to unlock this lesson"
                              : undefined
                          }
                          className="ui-btn ui-btn-soft"
                        >
                          Next lesson{" "}
                          {nextLesson && !nextUnlocked ? (
                            <Lock className="h-4 w-4" />
                          ) : (
                            <ArrowRight className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </section>

              <section className="mt-10 flex flex-wrap items-center gap-4 border-t border-ink/20 pt-6">
                <div>
                  <p className="eyebrow">Your take</p>
                  <h2 className="display mt-1 text-xl font-semibold text-ink">
                    Rate this course
                  </h2>
                </div>
                <Rating initialRating={rating} onRate={handleRate} />
              </section>
            </main>

            <aside className="lg:sticky lg:top-24 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
              <div className="border border-ink bg-card">
                <div className="border-b border-line p-5">
                  <p className="eyebrow">Your classroom</p>
                  <h2 className="display mt-1 text-xl font-semibold text-ink">
                    {courseData.courseTitle}
                  </h2>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <span className="ui-badge bg-lime text-ink">
                      {percent}% complete
                    </span>
                    <span className="font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
                      {completedCount} / {totalCount} lessons passed
                    </span>
                  </div>
                  <Line
                    strokeWidth={4}
                    percent={percent}
                    strokeColor="#F26B3A"
                    trailColor="#D8E2EF"
                    className="mt-3 w-full"
                  />
                  {(completionEligible || courseCompleted) && (
                    <div className="mt-4 border-t border-line pt-4">
                      {courseCompleted ? (
                        <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                          <Check className="h-4 w-4" /> Course completed
                        </p>
                      ) : (
                        <button
                          type="button"
                          onClick={handleCompleteCourse}
                          disabled={busyCourse}
                          aria-busy={busyCourse}
                          className="ui-btn ui-btn-primary w-full justify-center"
                        >
                          <Check className="h-4 w-4" />
                          {busyCourse ? "Completing..." : "Mark course complete"}
                        </button>
                      )}
                      {courseCompleted && certificateId && (
                        <Link
                          to={`/certificate/${certificateId}`}
                          className="link-underline mt-2 inline-flex font-mono text-xs font-semibold uppercase tracking-[0.08em] text-ink"
                        >
                          View certificate <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      )}
                    </div>
                  )}
                  {!courseCompleted && !completionEligible && completionReason && (
                    <p className="mt-3 text-xs leading-relaxed text-slate-500">
                      {completionReason}
                    </p>
                  )}
                  {progressError && (
                    <button
                      type="button"
                      onClick={fetchProgress}
                      className="link-underline mt-2 font-mono text-xs uppercase tracking-[0.08em] text-accent"
                    >
                      Progress couldn't load — retry
                    </button>
                  )}
                </div>

                <div className="space-y-2 p-3">
                  {(courseData.courseContent || []).map((chapter, chapterIndex) => {
                    const isOpen = openSections.has(chapterIndex);
                    return (
                      <div
                        key={chapter.chapterId || chapterIndex}
                        className="border border-ink/20 bg-canvas"
                      >
                        <button
                          type="button"
                          onClick={() => toggleSection(chapterIndex)}
                          aria-expanded={isOpen}
                          className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left transition-colors hover:bg-card"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="font-mono text-xs text-accent">
                              {String(chapterIndex + 1).padStart(2, "0")}
                            </span>
                            <span className="truncate text-sm font-semibold text-ink">
                              {chapter.chapterTitle}
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            <span className="hidden font-mono text-[11px] uppercase text-slate-500 sm:inline">
                              {calculateChapterTime(chapter)}
                            </span>
                            <ChevronDown
                              className={`h-4 w-4 text-slate-500 transition-transform ${
                                isOpen ? "rotate-180" : ""
                              }`}
                            />
                          </span>
                        </button>

                        {isOpen && (
                          <ul className="divide-y divide-line border-t border-line bg-card">
                            {(chapter.chapterContent || []).map(
                              (lecture, lectureIndex) => {
                                const lesson = lessons.find(
                                  (item) =>
                                    String(item.lectureId) ===
                                    String(lecture.lectureId)
                                );
                                if (!lesson) return null;
                                const globalIndex = lessons.indexOf(lesson);
                                const lessonLocked =
                                  !lesson.hasQuiz ||
                                  (globalIndex > 0 &&
                                    !hasPassed(
                                      courseProgress,
                                      lessons[globalIndex - 1]?.lectureId
                                    ));
                                const lessonPassed = hasPassed(
                                  courseProgress,
                                  lesson.lectureId
                                );
                                const lessonWatched = Boolean(
                                  findEntry(courseProgress, lesson.lectureId)?.watched
                                );
                                const isActive =
                                  String(lesson.lectureId) ===
                                  String(activeLectureId);
                                const status = lessonStatusLabel({
                                  locked: lessonLocked,
                                  passed: lessonPassed,
                                  watched: lessonWatched,
                                  hasQuiz: lesson.hasQuiz,
                                });

                                return (
                                  <li
                                    key={lecture.lectureId || lectureIndex}
                                    className={
                                      isActive
                                        ? "border-l-2 border-accent bg-ember-50"
                                        : ""
                                    }
                                  >
                                    <button
                                      type="button"
                                      onClick={() => selectLesson(lesson)}
                                      disabled={lessonLocked}
                                      aria-current={isActive ? "true" : undefined}
                                      aria-label={`${lecture.lectureTitle}, ${status}`}
                                      className="flex w-full items-start gap-3 px-3 py-3 text-left transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                      <span
                                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border ${
                                          lessonPassed
                                            ? "border-ink bg-lime text-ink"
                                            : lessonLocked
                                              ? "border-ink/25 text-slate-500"
                                              : "border-ink/25 text-transparent"
                                        }`}
                                      >
                                        {lessonLocked ? (
                                          <Lock className="h-3 w-3" />
                                        ) : (
                                          <Check className="h-3 w-3" />
                                        )}
                                      </span>
                                      <span className="min-w-0 flex-1">
                                        <span className="flex flex-wrap items-center justify-between gap-2">
                                          <span className="truncate text-sm font-medium text-ink">
                                            {lecture.lectureTitle}
                                          </span>
                                          <span className="font-mono text-[11px] uppercase text-slate-500">
                                            {humanizeDuration(
                                              (Number(lecture.lectureDuration) || 0) *
                                                60 *
                                                1000,
                                              ["h", "m"]
                                            )}
                                          </span>
                                        </span>
                                        <span className="mono mt-0.5 block text-xs uppercase tracking-[0.08em] text-slate-500">
                                          {status}
                                        </span>
                                      </span>
                                    </button>
                                  </li>
                                );
                              }
                            )}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {liveSessions.length > 0 && (
                <div className="mt-4 border border-ink bg-card p-5">
                  <p className="eyebrow">Live classes</p>
                  <h3 className="display mt-1 text-xl font-semibold text-ink">
                    Upcoming sessions
                  </h3>
                  <div className="mt-4 space-y-3">
                    {liveSessions.slice(0, 3).map((session) => (
                      <div
                        key={session.sessionId}
                        className="border-b border-line pb-3 last:border-b-0 last:pb-0"
                      >
                        <p className="text-sm font-semibold text-ink">
                          {session.title}
                        </p>
                        <p className="mono mt-1 flex items-center gap-1.5 text-xs uppercase tracking-[0.06em] text-slate-500">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatSessionDate(session.startsAt, session.timezone)}
                        </p>
                        {session.joinUrl ? (
                          <a
                            href={session.joinUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="link-underline mt-2 inline-flex items-center gap-1 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-accent"
                          >
                            <Video className="h-3.5 w-3.5" />
                            Join meeting
                          </a>
                        ) : (
                          <p className="mono mt-2 text-xs uppercase tracking-[0.08em] text-slate-500">
                            {isSessionUpcoming(session)
                              ? "Link not published yet"
                              : "Session ended"}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                  <Link
                    to="/live-classes"
                    className="ui-btn ui-btn-ghost mt-4 w-full"
                  >
                    All live classes <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              )}

              <div className="mt-4 flex items-start gap-3 border border-ink/20 bg-canvas p-4">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <p className="text-xs leading-relaxed text-slate-600">
                  Short lessons, saved progress, and a quiz after every lesson —
                  not just what you clicked.
                </p>
              </div>
            </aside>
          </div>
        </div>
      </div>

      <Footer />
    </>
  );
}

export default Player;
