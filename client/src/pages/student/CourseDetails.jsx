import { useCallback, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import humanizeDuration from "humanize-duration";

import { useAppConfig } from "../../context/AppContext";
import Loading from "../../components/students/Loading";
import ErrorState from "../../components/common/ErrorState";
import useAuthNavigation from "../../hooks/useAuthNavigation";
import RatingStars from "../../components/common/RatingStars";
import VideoPlayer from "../../components/common/VideoPlayer";
import Footer from "../../components/students/Footer";
import CourseReviews from "../../components/students/CourseReviews";
import CourseQA from "../../components/students/CourseQA";
import WishlistButton from "../../components/students/WishlistButton";
import { useCourseData } from "../../hooks/useCourseData";
import { useAuth } from "../../context/AuthContext";
import { useEnrollments } from "../../context/EnrollmentContext";
import {
  calculateChapterTime,
  calculateCourseDuration,
  calculateNumOfLectures,
  calculateRatings,
  sanitizeHtml,
  coursePriceLabel,
  formatMoney,
  isPaidCourse,
  classModeLabel,
  courseModeLabel,
  formatSessionDate,
  sessionProviderLabel,
  sessionVenue,
  getLiveSessions,
  isSessionUpcoming,
  sortLiveSessions,
  asText,
  getListItems,
  getPreviewVideo,
  getResources,
  levelLabel,
  resourceCount,
  statusLabel,
  visibilityLabel,
} from "../../utils/courseHelpers";
import { toast } from "react-toastify";
import axios from "axios";
import {
  ArrowRight,
  Book,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Layers,
  Play,
  Shield,
  Users,
  Video,
} from "../../components/common/Icons";

const stripHtml = (html) => {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(String(html), "text/html");
  return doc.body.textContent || "";
};

function CourseDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { courseData, loading, error, refetch } = useCourseData(id);

  const { backendUrl, currency } = useAppConfig();
  const { enrolledCourses, refetchEnrollments } = useEnrollments();
  const { getToken, userData, isStudent, isAdmin, isInstructor } = useAuth();

  const [openSections, setOpenSections] = useState(() => new Set([0]));
  const [enrolling, setEnrolling] = useState(false);
  const [playerData, setPlayerData] = useState(null);
  const [showFullDesc, setShowFullDesc] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);
  const { goToLogin } = useAuthNavigation();

  const isAlreadyEnrolled = useMemo(
    () =>
      Boolean(
        enrolledCourses?.some(
          (course) => String(course._id) === String(id)
        )
      ),
    [enrolledCourses, id]
  );

  const safeDescription = useMemo(
    () => sanitizeHtml(courseData?.courseDescription || ""),
    [courseData]
  );
  const isPaid = isPaidCourse(courseData);
  // Checkout is a learner flow; staff accounts never see it.
  const requiresPayment = isPaid && (isStudent || !userData);
  const educatorId =
    typeof courseData?.educator === "object"
      ? courseData?.educator?._id
      : courseData?.educator;
  const isCourseOwner =
    Boolean(userData) &&
    isInstructor &&
    Boolean(educatorId) &&
    String(educatorId) === String(userData?._id);
  // Admins oversee every course; educators only open courses they authored.
  const canOpenClassroom = Boolean(userData) && (isAdmin || isCourseOwner);

  // Legacy courses predate these fields; normalize before rendering.
  const subtitle = asText(courseData?.courseSubtitle);
  const objectives = getListItems(courseData?.objectives);
  const requirements = getListItems(courseData?.requirements);
  const tags = getListItems(courseData?.tags);
  const previewVideo = getPreviewVideo(courseData?.previewVideoUrl);
  const educator =
    courseData?.educator && typeof courseData.educator === "object"
      ? courseData.educator
      : null;
  const educatorName = educator?.name || "Growgar educator";
  const educatorBio =
    typeof educator?.bio === "string" ? educator.bio.trim() : "";

  const liveSessions = useMemo(
    () => sortLiveSessions(getLiveSessions(courseData)),
    [courseData]
  );

  const toggleSection = (index) => {
    setOpenSections((previous) => {
      const next = new Set(previous);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const enrollCourse = async () => {
    if (!userData) {
      goToLogin();
      return;
    }
    if (isAlreadyEnrolled) return;
    if (requiresPayment) {
      navigate(`/checkout/${courseData._id}`);
      return;
    }

    setEnrolling(true);
    try {
      const token = await getToken();
      const { data } = await axios.post(
        `${backendUrl}/api/user/enroll`,
        { courseId: courseData._id },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (data.status === "success") {
        toast.success(data.message || "Enrolled successfully!");
        await refetchEnrollments();
        refetch?.();
      } else {
        toast.error(data.message);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
    } finally {
      setEnrolling(false);
    }
  };

  const handleClose = useCallback(() => setPlayerData(null), []);

  if (loading && !courseData) return <Loading label="Loading course..." />;

  if (error || !courseData) {
    return (
      <>
        <div className="ui-page">
          <ErrorState
            title="Could not load this course"
            message={error || "This course is not available."}
            onRetry={refetch}
            backTo="/course-list"
            backLabel="Browse courses"
          />
        </div>
        <Footer />
      </>
    );
  }

  const chapters = courseData.courseContent || [];
  const ratings = courseData.courseRatings || [];
  const descriptionText = stripHtml(safeDescription);
  const ratingValue = calculateRatings(courseData);
  const lessonCount = calculateNumOfLectures(courseData);
  const durationLabel = calculateCourseDuration(courseData);
  const sectionCount = chapters.length;
  const resourceTotal = chapters.reduce(
    (total, chapter) =>
      total +
      (chapter.chapterContent || []).reduce(
        (sum, lecture) => sum + getResources(lecture).length,
        0
      ),
    0
  );

  return (
    <>
      <div className="paper-grid border-b border-line px-4 pb-16 pt-10 sm:px-8 md:px-16 lg:px-20">
        <div className="mx-auto max-w-[1500px]">
          <p className="mono inline-flex items-center gap-2 text-xs uppercase tracking-[0.08em] text-slate-500">
            <Link to="/" className="hover:text-accent">
              Home
            </Link>
            <span className="text-accent">/</span>
            <Link to="/course-list" className="hover:text-accent">
              Courses
            </Link>
            <span className="text-accent">/</span>
            <span>Course details</span>
          </p>

          <div className="mt-8 grid gap-12 md:grid-cols-[minmax(0,1fr)_380px] lg:gap-16">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <span className="ui-badge bg-lime text-ink">
                  {statusLabel(
                    courseData.status ||
                      (courseData.isPublished === false ? "draft" : "published")
                  )}
                </span>
                <span className="ui-badge">
                  {visibilityLabel(courseData.visibility)}
                </span>
                <span className="font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
                  {lessonCount} lessons · {durationLabel}
                </span>
              </div>

              <h1 className="display mt-5 max-w-3xl text-4xl font-semibold leading-[1.04] text-ink md:text-6xl">
                {courseData.courseTitle}
              </h1>
              {subtitle && (
                <p className="mt-4 max-w-3xl text-lg leading-relaxed text-slate-600">
                  {subtitle}
                </p>
              )}

              <div className="mt-6 max-w-2xl">
                {showFullDesc ? (
                  <div
                    className="rich-text break-words"
                    dangerouslySetInnerHTML={{ __html: safeDescription }}
                  />
                ) : (
                  <p className="text-sm leading-relaxed text-slate-600 break-words md:text-base">
                    {descriptionText.length > 220
                      ? `${descriptionText.slice(0, 220)}...`
                      : descriptionText}
                  </p>
                )}
                {descriptionText.length > 220 && (
                  <button
                    type="button"
                    onClick={() => setShowFullDesc((value) => !value)}
                    className="link-underline mt-3 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-accent"
                  >
                    {showFullDesc ? "Show less" : "Show more"}
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        showFullDesc ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                )}
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3 border-y border-ink/15 py-4 text-sm">
                <span className="font-mono font-semibold text-ink">
                  {ratingValue}
                </span>
                <RatingStars
                  rating={ratingValue}
                  parentStyles="flex gap-0.5 text-accent"
                  imgStyles="h-4 w-4"
                />
                <span className="text-slate-500">
                  ({ratings.length} {ratings.length === 1 ? "rating" : "ratings"})
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-500">
                  <Users className="h-3.5 w-3.5" />
                  {courseData.enrolledStudents?.length || 0}{" "}
                  {courseData.enrolledStudents?.length === 1 ? "learner" : "learners"}
                </span>
              </div>

              <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ["Category", asText(courseData.category) || "General"],
                  ["Level", levelLabel(courseData.level)],
                  ["Language", asText(courseData.language) || "English"],
                  ["Duration", durationLabel],
                  ["Sections", `${sectionCount}`],
                  ["Lessons", `${lessonCount}`],
                  ...(resourceTotal > 0 ? [["Resources", `${resourceTotal}`]] : []),
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="border border-ink/20 bg-card px-4 py-3"
                  >
                    <dt className="font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
                      {label}
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-ink">{value}</dd>
                  </div>
                ))}
              </dl>

              {tags.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {tags.map((tag) => (
                    <span key={tag} className="ui-badge bg-canvas text-slate-600">
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-6 rounded-card border border-line bg-paper p-4">
                <div className="flex items-center gap-3">
                  {educator?.imageUrl ? (
                    <img
                      src={educator.imageUrl}
                      alt=""
                      className="h-12 w-12 shrink-0 rounded-full border-2 border-cobalt/15 object-cover"
                    />
                  ) : (
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-lime font-display text-lg font-semibold text-cobalt">
                      {educatorName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="mono text-xs uppercase tracking-[0.08em] text-slate-500">
                      Your instructor
                    </p>
                    <p className="display mt-0.5 truncate font-semibold text-ink">
                      {educatorName}
                    </p>
                  </div>
                </div>
                {educatorBio && (
                  <p className="mt-3 border-t border-line pt-3 text-sm leading-relaxed text-slate-600">
                    {educatorBio}
                  </p>
                )}
              </div>

              {liveSessions.length > 0 && (
                <section className="mt-14">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <p className="eyebrow">01 / Live schedule</p>
                      <h2 className="display mt-2 text-3xl font-semibold text-ink">
                        Meet your educator
                      </h2>
                    </div>
                    <span className="ui-badge flex items-center gap-1.5 bg-lime text-ink">
                      <Video className="h-3.5 w-3.5" />
                      {courseModeLabel(courseData.courseMode)} · {classModeLabel(courseData.classMode)}
                    </span>
                  </div>

                  <div data-stagger className="mt-6 grid gap-3 md:grid-cols-2">
                    {liveSessions.map((session) => (
                      <article
                        key={session.sessionId}
                        data-reveal
                        className="reveal border border-ink bg-card p-5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="font-display text-lg font-semibold text-ink">
                              {session.title}
                            </h3>
                            <p className="mono mt-2 flex items-center gap-1.5 text-xs uppercase tracking-[0.06em] text-slate-500">
                              <Calendar className="h-3.5 w-3.5" />
                              {formatSessionDate(session.startsAt, session.timezone)}
                            </p>
                          </div>
                          <span
                            className={`ui-badge shrink-0 ${
                              isSessionUpcoming(session)
                                ? "bg-lime text-ink"
                                : "text-slate-500"
                            }`}
                          >
                            {isSessionUpcoming(session) ? "Upcoming" : "Finished"}
                          </span>
                        </div>
                        {session.description && (
                          <p className="mt-3 text-sm leading-relaxed text-slate-600">
                            {session.description}
                          </p>
                        )}
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                          <p className="mono text-xs uppercase tracking-[0.08em] text-slate-500">
                            {session.durationMinutes} min
                            {session.host ? ` · ${session.host}` : ""}
                            {" · "}
                            {sessionProviderLabel(session.provider)}
                          </p>
                          {session.provider === "offline" ? (
                            <span className="mono text-xs uppercase tracking-[0.08em] text-ink">
                              {sessionVenue(session, courseData) || "Venue to be announced"}
                            </span>
                          ) : isAlreadyEnrolled && session.joinUrl ? (
                            <a
                              href={session.joinUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ui-btn ui-btn-primary px-3 py-2 text-xs"
                            >
                              <Video className="h-3.5 w-3.5" />
                              Join meeting
                            </a>
                          ) : (
                            <span className="mono text-xs uppercase tracking-[0.08em] text-accent">
                              {isAlreadyEnrolled
                                ? "Link not published yet"
                                : "Enroll to get the link"}
                            </span>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}

              <section className="mt-14">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="eyebrow">02 / The syllabus</p>
                    <h2 className="display mt-2 text-3xl font-semibold text-ink">
                      Course structure
                    </h2>
                  </div>
                  <p className="hidden items-center gap-1.5 font-mono text-xs uppercase tracking-[0.08em] text-slate-500 sm:flex">
                    <Layers className="h-3.5 w-3.5" />
                    {sectionCount} section{sectionCount === 1 ? "" : "s"} · {lessonCount}{" "}
                    lesson{lessonCount === 1 ? "" : "s"}
                  </p>
                </div>

                <div className="mt-6 space-y-2">
                  {chapters.map((chapter, index) => {
                    const isOpen = openSections.has(index);
                    return (
                      <div key={chapter.chapterId || index} className="border border-ink/20 bg-card">
                        <button
                          type="button"
                          onClick={() => toggleSection(index)}
                          aria-expanded={isOpen}
                          className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left transition-colors hover:bg-canvas"
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <span className="font-mono text-xs text-accent">
                              {String(index + 1).padStart(2, "0")}
                            </span>
                            <span className="truncate font-semibold text-ink md:text-lg">
                              {chapter.chapterTitle}
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-3">
                            <span className="hidden font-mono text-xs uppercase tracking-[0.1em] text-slate-500 sm:inline">
                              {chapter.chapterContent?.length || 0} lessons ·{" "}
                              {calculateChapterTime(chapter)}
                            </span>
                            <ChevronDown
                              className={`h-4 w-4 text-slate-500 transition-transform ${
                                isOpen ? "rotate-180" : ""
                              }`}
                            />
                          </span>
                        </button>
                        <div
                          className={`overflow-hidden transition-all duration-300 ${
                            isOpen ? "max-h-[2000px]" : "max-h-0"
                          }`}
                        >
                          <ul className="divide-y divide-line border-t border-line">
                            {(chapter.chapterContent || []).map(
                              (lecture, lectureIndex) => (
                                <li
                                  key={lecture.lectureId || lectureIndex}
                                  className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-canvas"
                                >
                                  <Play className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-500" />
                                  <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-2">
                                    <p className="truncate text-sm font-medium text-slate-700">
                                      {lecture.lectureTitle}
                                      {lecture.isPreviewFree && (
                                        <span className="ui-badge ml-2 bg-lime text-ink">
                                          Free preview
                                        </span>
                                      )}
                                    </p>
                                    <div className="flex items-center gap-4">
                                      {lecture.isPreviewFree && lecture.lectureUrl && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPlayerData({
                                              ...lecture,
                                              chapter: index + 1,
                                              lecture: lectureIndex + 1,
                                            })
                                          }
                                          className="link-underline font-mono text-xs font-semibold uppercase tracking-[0.08em] text-accent"
                                        >
                                          Preview
                                        </button>
                                      )}
                                      {resourceCount(lecture) > 0 && (
                                        <span className="font-mono text-xs uppercase text-slate-500">
                                          {resourceCount(lecture)} resource
                                          {resourceCount(lecture) === 1 ? "" : "s"}
                                        </span>
                                      )}
                                      <span className="font-mono text-xs uppercase text-slate-500">
                                        {humanizeDuration(
                                          (Number(lecture.lectureDuration) || 0) *
                                            60 *
                                            1000,
                                          ["h", "m"]
                                        )}
                                      </span>
                                    </div>
                                  </div>
                                </li>
                              )
                            )}
                            {(chapter.chapterContent || []).length === 0 && (
                              <li className="px-4 py-4 font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
                                Lessons coming soon
                              </li>
                            )}
                          </ul>
                        </div>
                      </div>
                    );
                  })}
                  {chapters.length === 0 && (
                    <div className="border border-dashed border-ink/30 bg-canvas p-8 text-center">
                      <p className="display text-xl text-ink">Lessons will appear here soon.</p>
                    </div>
                  )}
                </div>
              </section>

              {objectives.length > 0 && (
                <section className="mt-14">
                  <p className="eyebrow">What you&apos;ll learn</p>
                  <h2 className="display mt-2 text-3xl font-semibold text-ink">
                    Learning objectives
                  </h2>
                  <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                    {objectives.map((objective) => (
                      <li
                        key={objective}
                        className="flex items-start gap-2 border border-ink/20 bg-card p-4 text-sm leading-relaxed text-slate-700"
                      >
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                        {objective}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {requirements.length > 0 && (
                <section className="mt-14">
                  <p className="eyebrow">Before you start</p>
                  <h2 className="display mt-2 text-3xl font-semibold text-ink">
                    Requirements
                  </h2>
                  <ul className="mt-5 space-y-2 text-sm leading-relaxed text-slate-600">
                    {requirements.map((requirement) => (
                      <li key={requirement} className="flex items-start gap-2">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 bg-accent" />
                        {requirement}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section className="mt-14">
                <p className="eyebrow">03 / The details</p>
                <h2 className="display mt-2 text-3xl font-semibold text-ink">
                  Course description
                </h2>
                <div
                  className="rich-text mt-5 max-w-3xl break-words"
                  dangerouslySetInnerHTML={{ __html: safeDescription }}
                />
              </section>

              <CourseReviews course={courseData} isEnrolled={isAlreadyEnrolled} />
              <CourseQA course={courseData} isEnrolled={isAlreadyEnrolled} />
            </div>

            <aside className="md:sticky md:top-24 md:self-start">
              <div className="border border-ink bg-card">
                <div className="relative border-b border-ink bg-paper">
                  {courseData.courseThumbnail ? (
                    <img
                      src={courseData.courseThumbnail}
                      alt=""
                      className="aspect-video w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-video items-center justify-center">
                      <span className="display text-5xl text-ink/20">m.</span>
                    </div>
                  )}
                  <span
                    className={`absolute left-4 top-4 border px-2 py-1 font-mono text-xs uppercase tracking-[0.08em] ${
                      isPaid ? "border-ink bg-ink text-paper" : "border-ink bg-lime text-ink"
                    }`}
                  >
                    {isPaid ? "Paid course" : "Free enrollment"}
                  </span>
                  {previewVideo && (
                    <button
                      type="button"
                      onClick={() => setPreviewOpen(true)}
                      className="ui-btn ui-btn-primary absolute bottom-4 left-4 right-4 py-2 text-xs"
                    >
                      <Play className="h-3.5 w-3.5" /> Watch free preview
                    </button>
                  )}
                </div>

                <div className="p-6">
                  <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.08em] text-accent">
                    <Clock className="h-3.5 w-3.5" /> Lifetime access
                  </div>
                  <div className="mt-4 flex flex-wrap items-baseline gap-3">
                    <p className="display text-5xl font-semibold text-ink">
                      {coursePriceLabel(courseData, currency)}
                    </p>
                    {isPaid && Number(courseData.discount) > 0 && (
                      <>
                        <span className="font-mono text-sm text-slate-400 line-through">
                          {formatMoney(courseData.coursePrice, currency)}
                        </span>
                        <span className="ui-badge bg-lime text-ink">
                          {courseData.discount}% off
                        </span>
                      </>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-slate-500">
                    {isCourseOwner
                      ? "You teach this course — open the classroom directly."
                      : requiresPayment
                        ? "Pay by UPI, add your order number as the reference, and an admin will unlock access."
                        : isPaid
                          ? "Included with your staff account."
                          : "Learn at your own pace, on your own time."}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center gap-3 border-y border-line py-4 text-sm text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <RatingStars
                        rating={ratingValue}
                        parentStyles="flex gap-0.5 text-accent"
                        imgStyles="h-3.5 w-3.5"
                      />
                      {ratingValue}
                    </span>
                    <span className="h-4 w-px bg-line" />
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" /> {calculateCourseDuration(courseData)}
                    </span>
                    <span className="h-4 w-px bg-line" />
                    <span className="inline-flex items-center gap-1.5">
                      <Book className="h-3.5 w-3.5" /> {lessonCount} lessons
                    </span>
                    <span className="h-4 w-px bg-line" />
                    <span className="inline-flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5" /> {sectionCount} sections
                    </span>
                  </div>

                  {isAlreadyEnrolled ? (
                    <Link
                      to={`/player/${courseData._id}`}
                      className="ui-btn ui-btn-primary mt-6 w-full py-3"
                    >
                      Continue learning <ArrowRight className="h-4 w-4" />
                    </Link>
                  ) : canOpenClassroom ? (
                    <Link
                      to={`/player/${courseData._id}`}
                      className="ui-btn ui-btn-primary mt-6 w-full py-3"
                    >
                      Open classroom <ArrowRight className="h-4 w-4" />
                    </Link>
                  ) : isStudent || !userData ? (
                    <button
                      type="button"
                      onClick={
                        requiresPayment
                          ? () => navigate(`/checkout/${courseData._id}`)
                          : enrollCourse
                      }
                      disabled={enrolling}
                      className="ui-btn ui-btn-primary mt-6 w-full py-3"
                    >
                      {requiresPayment
                        ? !userData
                          ? "Sign in to pay"
                          : "Pay & enroll"
                        : !userData
                          ? "Sign in to enroll"
                          : enrolling
                            ? "Enrolling..."
                            : "Enroll now"}
                      {!enrolling && <ArrowRight className="h-4 w-4" />}
                    </button>
                  ) : (
                    <Link
                      to="/educator"
                      className="ui-btn ui-btn-ghost mt-6 w-full py-3"
                    >
                      Manage courses in the studio{" "}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  )}

                  {isStudent && (
                    <div className="mt-3 flex justify-center">
                      <WishlistButton
                        courseId={courseData._id}
                        showLabel
                        className="w-full hover:text-accent"
                      />
                    </div>
                  )}

                  <div className="mt-6 border-t border-line pt-5">
                    <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                      What's included
                    </h3>
                    <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
                      {[
                        "Lifetime access to every lesson",
                        "Quiz and certificate of completion",
                        "Progress saved as you go",
                        "Free previews where available",
                      ].map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-start gap-3 border border-ink/20 bg-canvas p-4">
                <Shield className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <p className="text-xs leading-relaxed text-slate-600">
                  Quiz answers are graded on the server. Course content stays
                  hidden until you enroll.
                </p>
              </div>
            </aside>
          </div>
        </div>
      </div>

      {playerData && (
        <VideoPlayer
          lecture={playerData}
          onClose={handleClose}
          showMarkComplete={false}
          isCompleted={false}
        />
      )}
      {previewOpen && previewVideo && (
        <VideoPlayer
          lecture={{ ...previewVideo, lectureDuration: 0 }}
          onClose={() => setPreviewOpen(false)}
          showMarkComplete={false}
          isCompleted={false}
        />
      )}
      <Footer />
    </>
  );
}

export default CourseDetails;
