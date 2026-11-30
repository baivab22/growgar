import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Line } from "rc-progress";
import { toast } from "react-toastify";
import { useAppConfig } from "../../context/AppContext";
import { useEnrollments } from "../../context/EnrollmentContext";
import { useAuth } from "../../context/AuthContext";
import { useCourses } from "../../context/CourseContext";
import {
  calculateCourseDuration,
  calculateNumOfLectures,
  isPaidCourse,
} from "../../utils/courseHelpers";
import Footer from "../../components/students/Footer";
import CourseCard from "../../components/students/CourseCard";
import Loading from "../../components/students/Loading";
import EmptySection from "../../components/common/EmptySection";
import useAuthNavigation from "../../hooks/useAuthNavigation";
import axios from "axios";
import { assets } from "../../assets/assets";
import {
  ArrowRight,
  Book,
  Certificate,
  Check,
  Clock,
} from "../../components/common/Icons";

// PDF downloads are authenticated blob responses, not JSON; decode API
// errors from the blob body so learners get a useful message.
const readBlobError = async (error) => {
  const body = error?.response?.data;
  if (body instanceof Blob) {
    try {
      const parsed = JSON.parse(await body.text());
      return parsed.message || "Could not download the certificate PDF.";
    } catch {
      return "Could not download the certificate PDF.";
    }
  }
  return error?.message || "Could not download the certificate PDF.";
};

const savePdfBlob = (blob, fileName) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
};

function CertificateDownloadButton({ certificateId, compact = false }) {
  const { apiRequest } = useAuth();
  const [downloading, setDownloading] = useState(false);

  if (!certificateId) return null;

  const download = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const response = await apiRequest(
        `/api/certificates/${encodeURIComponent(certificateId)}/pdf`,
        { responseType: "blob" }
      );
      const blob =
        response?.data instanceof Blob
          ? response.data
          : new Blob([response?.data], { type: "application/pdf" });
      savePdfBlob(blob, `growgar-certificate-${certificateId}.pdf`);
      toast.success("Certificate PDF downloaded");
    } catch (error) {
      toast.error(await readBlobError(error));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={download}
      disabled={downloading}
      title="Download certificate PDF"
      className={
        compact
          ? "inline-flex items-center gap-1 font-mono text-xs text-accent underline underline-offset-4 disabled:opacity-60"
          : "ui-btn ui-btn-soft px-3 py-1.5 text-xs"
      }
    >
      <Certificate className="h-3.5 w-3.5" />
      {downloading ? "Preparing PDF..." : compact ? "PDF" : "Download PDF"}
    </button>
  );
}

const paymentCtaLabel = (payment) => {
  if (!payment) return "Payment options";
  if (payment.status === "pending") return "Complete payment";
  if (payment.status === "rejected") return "Submit new proof";
  if (payment.status === "submitted") return "View payment proof";
  return "Payment details";
};

function SummaryCard({ label, value }) {
  return (
    <div className="ui-card ui-card-hover">
      <p className="font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
        {label}
      </p>
      <p className="display mt-3 text-4xl font-semibold text-ink">{value}</p>
    </div>
  );
}

function CourseTile({ course, progress }) {
  const percent = progress?.progressPercent || course.progressPercent || 0;
  const completed = progress?.lectureCompleted ?? course.completedLectures ?? 0;
  const total = progress?.totalLectures ?? course.totalLectures ?? 0;
  const certificateId = progress?.certificateId || course.certificateId;

  return (
    <article className="ui-card flex min-w-0 flex-col">
      <div className="flex min-w-0 items-start gap-4">
        <img
          src={course.courseThumbnail}
          alt=""
          className="h-16 w-20 shrink-0 border border-ink/15 object-cover"
        />
        <div className="min-w-0 flex-1">
          <Link
            to={`/player/${course._id}`}
            className="block truncate font-medium text-ink hover:text-accent"
          >
            {course.courseTitle}
          </Link>
          <p className="mt-1 truncate text-xs text-slate-500">
            {course.category || "Course"}
          </p>
          <Line
            strokeWidth={3}
            percent={percent}
            strokeColor="#F26B3A"
            trailColor="#D8E2EF"
            className="mt-3 w-full"
          />
          <p className="mt-1 text-xs text-slate-500">{percent}% complete</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
        <span className="font-mono text-xs text-slate-500">
          {completed} / {total} lessons
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to={`/player/${course._id}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-accent underline"
          >
            {certificateId ? "Resume" : "Open course"}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          {certificateId && (
            <>
              <Link
                to={`/certificate/${encodeURIComponent(certificateId)}`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent underline"
              >
                View certificate
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <CertificateDownloadButton certificateId={certificateId} compact />
            </>
          )}
        </div>
      </div>
    </article>
  );
}

function MyEnrollments() {
  const navigate = useNavigate();
  const { backendUrl } = useAppConfig();
  const { getToken, userData, isStudent } = useAuth();
  const { enrolledCourses, loading: enrollmentLoading, refetchEnrollments } =
    useEnrollments();
  const { allCourses, loading: catalogLoading } = useCourses();

  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [useFallback, setUseFallback] = useState(false);
  const [progressByCourse, setProgressByCourse] = useState({});
  const [paymentsByCourse, setPaymentsByCourse] = useState({});
  const [loadingProgress, setLoadingProgress] = useState(false);
  const [progressError, setProgressError] = useState(null);
  const { goToLogin } = useAuthNavigation();

  const userId = userData?._id;

  useEffect(() => {
    if (!userId) {
      setDashboard(null);
      setProgressByCourse({});
      setUseFallback(false);
      return undefined;
    }

    let active = true;
    setDashboardLoading(true);
    (async () => {
      try {
        const token = await getToken();
        const { data } = await axios.get(`${backendUrl}/api/user/dashboard`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!data?.success && data?.status !== "success") {
          throw new Error(data?.message || "Could not load your dashboard");
        }
        const payload = data.data || {};
        if (!active) return;
        setDashboard(payload);
        setUseFallback(false);
        setProgressError(null);
        setProgressByCourse(
          Object.fromEntries(
            (payload.courses || []).map((course) => [
              String(course._id),
              {
                lectureCompleted: course.completedLectures || 0,
                totalLectures: course.totalLectures || 0,
                progressPercent: course.progressPercent || 0,
                certificateId: course.certificateId || null,
                completed: Boolean(course.completed),
              },
            ])
          )
        );
      } catch {
        // The dashboard is optional: the enrollment list below still works.
        if (active) {
          setDashboard(null);
          setProgressByCourse({});
          setUseFallback(true);
        }
      } finally {
        if (active) setDashboardLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [backendUrl, getToken, userId, isStudent]);

  useEffect(() => {
    if (!userId || !isStudent) {
      setPaymentsByCourse({});
      return undefined;
    }
    let active = true;
    (async () => {
      try {
        const token = await getToken();
        const { data } = await axios.get(
          `${backendUrl}/api/payments/my?limit=100`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (data?.success && active) {
          setPaymentsByCourse(
            Object.fromEntries(
              (data.data?.payments || []).map((payment) => [
                String(payment.courseId?._id || payment.courseId),
                payment,
              ])
            )
          );
        }
      } catch {
        // Payment links are a convenience; a failure must not block courses.
      }
    })();
    return () => {
      active = false;
    };
  }, [backendUrl, getToken, userId, isStudent]);

  useEffect(() => {
    if (userData) refetchEnrollments();
  }, [userData, refetchEnrollments]);

  const getCourseProgress = useCallback(async () => {
    if (enrolledCourses.length === 0) {
      setProgressByCourse({});
      return;
    }
    setLoadingProgress(true);
    setProgressError(null);
    try {
      const token = await getToken();
      // Repair any older progress records that qualify for a certificate.
      await axios
        .post(
          `${backendUrl}/api/certificates/issue`,
          {},
          { headers: { Authorization: `Bearer ${token}` } }
        )
        .catch(() => null);
      const results = await Promise.allSettled(
        enrolledCourses.map(async (course) => {
          const { data } = await axios.post(
            `${backendUrl}/api/user/get-course-progress`,
            { courseId: course._id },
            { headers: { Authorization: `Bearer ${token}` } }
          );
          const progressData = data?.data?.progressData;
          return [
            String(course._id),
            {
              lectureCompleted: progressData?.lectureCompleted?.length || 0,
              totalLectures: data?.data?.totalLectures || calculateNumOfLectures(course),
              progressPercent: data?.data?.progressPercent || 0,
              certificateId: progressData?.certificateId || null,
            },
          ];
        })
      );
      const failed = results.some((result) => result.status === "rejected");
      if (failed) setProgressError("Some progress could not be loaded.");
      setProgressByCourse(
        Object.fromEntries(
          results
            .filter((result) => result.status === "fulfilled")
            .map((result) => result.value)
        )
      );
    } catch (error) {
      const message =
        error.response?.data?.message ||
        error.message ||
        "Could not load course progress.";
      setProgressError(message);
      toast.error(message);
    } finally {
      setLoadingProgress(false);
    }
  }, [backendUrl, enrolledCourses, getToken]);

  useEffect(() => {
    if (userData && useFallback && !enrollmentLoading) getCourseProgress();
  }, [userData, useFallback, enrollmentLoading, getCourseProgress]);

  // Dashboard data drives the list; enrollment records add details the
  // dashboard does not carry (duration, chapters and pricing).
  const courses = useMemo(() => {
    if (dashboard?.courses) {
      const detailsById = new Map(
        enrolledCourses.map((course) => [String(course._id), course])
      );
      return dashboard.courses.map((course) => ({
        ...(detailsById.get(String(course._id)) || {}),
        ...course,
      }));
    }
    return enrolledCourses;
  }, [dashboard, enrolledCourses]);

  // Signed-in learners can keep browsing the catalog without leaving their
  // dashboard. Hide courses they already own so the list stays useful.
  const availableCourses = useMemo(() => {
    const enrolledIds = new Set(courses.map((course) => String(course._id)));
    return (Array.isArray(allCourses) ? allCourses : [])
      .filter((course) => !enrolledIds.has(String(course._id)))
      .slice(0, 3);
  }, [allCourses, courses]);

  const progressFor = (course) =>
    progressByCourse[String(course._id)] ||
    (dashboard?.courses
      ? {
          lectureCompleted: course.completedLectures || 0,
          totalLectures: course.totalLectures || 0,
          progressPercent: course.progressPercent || 0,
          certificateId: course.certificateId || null,
        }
      : null);

  const summary = useMemo(() => {
    if (dashboard?.summary) return dashboard.summary;
    const percents = courses.map(
      (course) => progressByCourse[String(course._id)]?.progressPercent || 0
    );
    const completed = percents.filter((percent) => percent >= 100).length;
    return {
      enrolledCourses: courses.length,
      completedCourses: completed,
      inProgress: courses.length - completed,
      overallProgress: percents.length
        ? Math.round(percents.reduce((sum, value) => sum + value, 0) / percents.length)
        : 0,
    };
  }, [dashboard, courses, progressByCourse]);

  const sections = useMemo(() => {
    if (dashboard) {
      const byId = new Map(courses.map((course) => [String(course._id), course]));
      const enrich = (list) =>
        (list || []).map((course) => byId.get(String(course._id)) || course);
      return {
        continueLearning: enrich(dashboard.continueLearning),
        recentlyAccessed: enrich(dashboard.recentlyAccessed),
        completedCoursesList: enrich(dashboard.completedCoursesList),
      };
    }
    const withProgress = courses.map((course) => ({
      ...course,
      ...(progressByCourse[String(course._id)] || {}),
    }));
    const byRecency = (a, b) =>
      new Date(b.lastAccessedAt || b.createdAt || 0) -
      new Date(a.lastAccessedAt || a.createdAt || 0);
    return {
      continueLearning: withProgress
        .filter((course) => !course.completed && (course.progressPercent || 0) > 0)
        .sort(byRecency)
        .slice(0, 4),
      recentlyAccessed: [...withProgress].sort(byRecency).slice(0, 6),
      completedCoursesList: withProgress.filter(
        (course) => course.progressPercent >= 100 || course.certificateId
      ),
    };
  }, [dashboard, courses, progressByCourse]);

  const statusFor = (course, progress) => {
    if (progress?.certificateId) return "View certificate";
    if (progress?.quizPassed && (progress?.progressPercent || 0) >= 100) {
      return "Finish course";
    }
    if ((progress?.progressPercent || 0) >= 100) return "Finish course";
    if ((progress?.progressPercent || 0) >= 70) return "Continue quizzes";
    if (course.courseContent?.length) return "Continue";
    return "Start learning";
  };

  const initialLoading =
    Boolean(userData) &&
    courses.length === 0 &&
    (dashboardLoading || enrollmentLoading || (useFallback && loadingProgress));

  return (
    <>
      <div className="ui-page min-h-[70vh]">
        <header className="flex flex-wrap items-end justify-between gap-5 border-b border-ink/20 pb-6">
          <div>
            <p className="eyebrow">Account / Learning</p>
            <h1 className="display mt-2 text-4xl font-semibold text-ink md:text-5xl">
              My enrollments
            </h1>
            <p className="mt-3 text-sm text-slate-600">
              Track your progress and pick up where you left off.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/course-list" className="ui-btn ui-btn-ghost">
              Browse courses <ArrowRight className="h-4 w-4" />
            </Link>
            {isStudent && (
              <Link to="/payments" className="ui-btn ui-btn-ghost">
                My payments <ArrowRight className="h-4 w-4" />
              </Link>
            )}
            <Link to="/certificates" className="ui-btn ui-btn-ghost">
              My certificates <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </header>

        {!userData ? (
          <div className="ui-card mt-6">
            <EmptySection
              imageSrc={assets.cat_pana}
              title="Sign in to see your courses"
              description="Your enrollments and progress are tied to your account."
              actionLabel="Sign in"
              onAction={() => goToLogin()}
            />
          </div>
        ) : initialLoading ? (
          <Loading label="Loading your enrollments..." compact />
        ) : (
          <>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <SummaryCard
                label="Enrolled courses"
                value={summary.enrolledCourses}
              />
              <SummaryCard label="In progress" value={summary.inProgress} />
              <SummaryCard
                label="Completed courses"
                value={summary.completedCourses}
              />
              <SummaryCard
                label="Overall progress"
                value={`${summary.overallProgress}%`}
              />
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <section className="ui-card">
                <h2 className="ui-section-title flex items-center gap-2">
                  <Book className="h-5 w-5 text-accent" /> Continue learning
                </h2>
                <p className="ui-subtitle">Pick up where you left off.</p>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {sections.continueLearning.length === 0 ? (
                    <p className="text-sm text-slate-500 sm:col-span-2">
                      No courses in progress right now.
                    </p>
                  ) : (
                    sections.continueLearning.map((course) => (
                      <CourseTile
                        key={course._id}
                        course={course}
                        progress={progressFor(course)}
                      />
                    ))
                  )}
                </div>
              </section>

              <section className="ui-card">
                <h2 className="ui-section-title flex items-center gap-2">
                  <Clock className="h-5 w-5 text-accent" /> Recently accessed
                </h2>
                <p className="ui-subtitle">Your most recent courses.</p>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {sections.recentlyAccessed.length === 0 ? (
                    <p className="text-sm text-slate-500 sm:col-span-2">
                      Open a course to see it here.
                    </p>
                  ) : (
                    sections.recentlyAccessed.map((course) => (
                      <CourseTile
                        key={course._id}
                        course={course}
                        progress={progressFor(course)}
                      />
                    ))
                  )}
                </div>
              </section>
            </div>

            <section className="ui-card mt-6">
              <h2 className="ui-section-title flex items-center gap-2">
                <Certificate className="h-5 w-5 text-accent" /> Completed courses
              </h2>
              <p className="ui-subtitle">Courses you have finished.</p>
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {sections.completedCoursesList.length === 0 ? (
                  <p className="text-sm text-slate-500 sm:col-span-2 lg:col-span-3">
                    Finish a course to see it here.
                  </p>
                ) : (
                  sections.completedCoursesList.map((course) => (
                    <CourseTile
                      key={course._id}
                      course={course}
                      progress={progressFor(course)}
                    />
                  ))
                )}
              </div>
            </section>

            <section className="ui-card mt-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="ui-section-title flex items-center gap-2">
                    <Book className="h-5 w-5 text-accent" /> Available courses
                  </h2>
                  <p className="ui-subtitle">
                    More courses you can enroll in right now.
                  </p>
                </div>
                <Link
                  to="/course-list"
                  className="link-underline font-mono text-xs font-semibold uppercase tracking-[0.08em] text-cobalt hover:text-accent"
                >
                  Browse all courses <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              {catalogLoading ? (
                <div className="mt-5">
                  <Loading label="Loading available courses..." compact />
                </div>
              ) : availableCourses.length > 0 ? (
                <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {availableCourses.map((course, index) => (
                    <CourseCard
                      key={course._id}
                      course={course}
                      index={index}
                    />
                  ))}
                </div>
              ) : (
                <p className="mt-5 text-sm text-slate-500">
                  You have explored every available course. New ones are on the
                  way.
                </p>
              )}
            </section>

            <section className="ui-card mt-6 overflow-hidden p-0">
              {useFallback && progressError && (
                <div className="border-b border-amber-100 bg-amber-50 px-5 py-3 text-sm text-amber-800">
                  {progressError}{" "}
                  <button
                    type="button"
                    onClick={getCourseProgress}
                    className="font-semibold underline"
                  >
                    Retry
                  </button>
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="ui-table min-w-[680px]">
                  <thead className="border-b border-slate-200 bg-slate-50">
                    <tr>
                      <th className="ui-th">Course</th>
                      <th className="ui-th">Duration</th>
                      <th className="ui-th">Completed</th>
                      <th className="ui-th text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {courses.length === 0 ? (
                      <tr>
                        <td colSpan="4" className="p-0">
                          <EmptySection
                            imageSrc={assets.cat_pana}
                            title="No enrollments yet"
                            description="Browse the catalog and enroll in a course to get started."
                            actionLabel="Browse courses"
                            onAction={() => navigate("/course-list")}
                          />
                        </td>
                      </tr>
                    ) : (
                      courses.map((course) => {
                        const progress = progressFor(course);
                        const percent = progress?.progressPercent || 0;
                        const certificateId = progress?.certificateId;
                        const payment = paymentsByCourse[String(course._id)];
                        const needsPayment =
                          isStudent &&
                          (isPaidCourse(course) || Boolean(payment));
                        const paymentTarget =
                          payment && ["pending", "rejected"].includes(payment.status)
                            ? `/checkout/${course._id}`
                            : "/payments";
                        return (
                          <tr key={course._id} className="hover:bg-slate-50/70">
                            <td className="ui-td">
                              <div className="flex items-center gap-4">
                                <img
                                  src={course.courseThumbnail}
                                  alt=""
                                  className="h-14 w-20 shrink-0 border border-ink/15 object-cover"
                                />
                                <div className="min-w-0 flex-1">
                                  <Link
                                    to={`/player/${course._id}`}
                                    className="block truncate font-medium text-ink hover:text-accent"
                                  >
                                    {course.courseTitle}
                                  </Link>
                                  <Line
                                    strokeWidth={3}
                                    percent={percent}
                                    strokeColor="#F26B3A"
                                    trailColor="#D8E2EF"
                                    className="mt-2 w-full"
                                  />
                                  <p className="mt-1 text-xs text-slate-500">
                                    {loadingProgress && !progress
                                      ? "Loading progress..."
                                      : `${percent}% complete`}
                                  </p>
                                  {needsPayment && (
                                    <Link
                                      to={paymentTarget}
                                      className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-accent underline"
                                    >
                                      {paymentCtaLabel(payment)}
                                      <ArrowRight className="h-3 w-3" />
                                    </Link>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="ui-td text-slate-600">
                              {calculateCourseDuration(course)}
                            </td>
                            <td className="ui-td text-slate-600">
                              {progress
                                ? `${progress.lectureCompleted} / ${progress.totalLectures} lessons`
                                : "—"}
                            </td>
                            <td className="ui-td text-right">
                              <div className="flex flex-wrap items-center justify-end gap-2">
                                <Link
                                  to={
                                    certificateId
                                      ? `/certificate/${encodeURIComponent(certificateId)}`
                                      : `/player/${course._id}`
                                  }
                                  className={
                                    certificateId
                                      ? "ui-btn ui-btn-primary"
                                      : "ui-btn ui-btn-soft"
                                  }
                                >
                                  {certificateId && (
                                    <Check className="h-3.5 w-3.5" />
                                  )}
                                  {statusFor(course, progress)}
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </Link>
                                {certificateId && (
                                  <CertificateDownloadButton
                                    certificateId={certificateId}
                                    compact
                                  />
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
      <Footer />
    </>
  );
}

export default MyEnrollments;
