import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  calculateNumOfLectures,
  calculateRatings,
  classModeLabel,
  courseModeLabel,
  finalCoursePrice,
  formatMoney,
  isPaidCourse,
} from "../../utils/courseHelpers";
import { useAppConfig } from "../../context/AppContext";
import RatingStars from "../common/RatingStars";
import WishlistButton from "./WishlistButton";
import { ArrowUpRight, Play, Users, Video } from "../common/Icons";

function CourseCard({ course, index = 0, onWishlistChange }) {
  const [imageError, setImageError] = useState(false);
  const { currency } = useAppConfig();

  useEffect(() => {
    setImageError(false);
  }, [course?.courseThumbnail]);

  if (!course) return null;

  const courseRatings = Array.isArray(course.courseRatings)
    ? course.courseRatings
    : [];
  const fallbackEnrollment = Array.isArray(course.enrolledStudents)
    ? course.enrolledStudents.length
    : 0;
  const ratingValue = Number(course.ratingAverage);
  const averageRating =
    Number.isFinite(ratingValue) && ratingValue > 0
      ? ratingValue
      : calculateRatings(course);
  const reviewCount = Number(course.ratingCount) || courseRatings.length;
  const enrolledCount = Number(course.enrollmentCount) || fallbackEnrollment;
  const derivedLessons = Array.isArray(course.courseContent)
    ? calculateNumOfLectures(course)
    : 0;
  const lessonCount = Number(course.lessonCount) || derivedLessons;
  const lessonLabel = lessonCount
    ? `${lessonCount} lesson${lessonCount === 1 ? "" : "s"}`
    : "Self-paced";
  const educatorName = course.educator?.name?.includes("null")
    ? course.educator.name.split(" ")[0]
    : course.educator?.name || "Growgar educator";
  const educatorInitials =
    educatorName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "G";
  const educatorAvatar =
    typeof course.educator?.imageUrl === "string" && course.educator.imageUrl.trim()
      ? course.educator.imageUrl.trim()
      : "";
  const category = course.category || "General";
  const level = course.level && course.level !== "all" ? course.level : "All levels";
  const paid = isPaidCourse(course);
  const discount = Math.max(0, Number(course.discount) || 0);
  const hasThumbnail = Boolean(course.courseThumbnail) && !imageError;
  const courseLink = course._id ? `/course/${course._id}` : "/course-list";
  const modeLabel = `${courseModeLabel(course.courseMode)} · ${classModeLabel(
    course.classMode
  )}`;

  const handleMouseMove = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty("--my", `${event.clientY - rect.top}px`);
  };

  return (
    <div
      className="reveal h-full"
      data-reveal
      style={{ "--reveal-delay": `${(index % 4) * 70}ms` }}
    >
      <article
        onMouseMove={handleMouseMove}
        className="course-surface group relative flex h-full flex-col rounded-card"
      >
        <Link
          to={courseLink}
          onClick={() => window.scrollTo(0, 0)}
          className="flex h-full flex-col rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/40"
          aria-label={`Open course: ${course.courseTitle || "Untitled course"}`}
        >
          <div className="relative aspect-[16/10] w-full overflow-hidden bg-paper">
            {hasThumbnail ? (
              <img
                src={course.courseThumbnail}
                alt=""
                loading="lazy"
                onError={() => setImageError(true)}
                className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
              />
            ) : (
              <div className="relative flex h-full w-full items-center justify-center bg-gradient-to-br from-cobalt/15 via-paper to-lime/50">
                <span
                  aria-hidden="true"
                  className="absolute -right-8 -top-10 h-32 w-32 rounded-full border border-cobalt/20"
                />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-8 -left-6 h-24 w-24 rounded-full bg-lime/60 blur-xl"
                />
                <span className="display relative text-5xl font-semibold text-cobalt/40">
                  g.
                </span>
              </div>
            )}

            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/5 to-transparent"
            />

            <span className="absolute left-4 top-4 max-w-[55%] truncate rounded-full border border-white/25 bg-black/65 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-white backdrop-blur-md">
              {category}
            </span>

            <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-line/70 bg-card/95 px-3 py-1.5 text-xs font-bold text-ink shadow-sm backdrop-blur-md">
                <span className={paid ? "text-accent-dark" : "text-cobalt"}>
                  {paid ? formatMoney(finalCoursePrice(course), currency) : "Free"}
                </span>
                {paid && discount > 0 && (
                  <s className="text-[10px] font-medium text-slate-400">
                    {formatMoney(course.coursePrice, currency)}
                  </s>
                )}
              </span>
              <span className="mono inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-black/70 px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-white backdrop-blur-md">
                <Play className="h-3 w-3" />
                {lessonLabel}
              </span>
            </div>
          </div>

          <div className="relative z-[1] flex flex-1 flex-col p-5 text-left">
            <div className="flex items-center gap-2">
              {educatorAvatar ? (
                <img
                  src={educatorAvatar}
                  alt=""
                  loading="lazy"
                  className="h-7 w-7 shrink-0 rounded-full border border-cobalt/15 object-cover"
                />
              ) : (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-lime text-[10px] font-bold text-cobalt">
                  {educatorInitials}
                </span>
              )}
              <span className="truncate text-xs font-medium text-slate-600">
                {educatorName}
              </span>
              <div className="ml-auto inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-ink">
                {averageRating}
                <RatingStars
                  rating={averageRating}
                  parentStyles="flex text-accent-dark"
                  imgStyles="h-3.5 w-3.5"
                />
                <span className="font-normal text-slate-400">({reviewCount})</span>
              </div>
            </div>

            <h3 className="display mt-3 line-clamp-2 text-[20px] font-semibold leading-snug text-ink transition-colors group-hover:text-cobalt">
              {course.courseTitle || "Untitled course"}
            </h3>

            {course.courseSubtitle && (
              <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">
                {course.courseSubtitle}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-lime px-2.5 py-1 text-[11px] font-semibold capitalize text-cobalt">
                {level}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-paper px-2.5 py-1 text-[11px] font-medium text-slate-600">
                <Users className="h-3 w-3" />
                {enrolledCount} learner{enrolledCount === 1 ? "" : "s"}
              </span>
              {course.classMode !== "recorded" && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-paper px-2.5 py-1 text-[11px] font-medium text-slate-600">
                  <Video className="h-3 w-3" />
                  Live
                </span>
              )}
            </div>

            <div className="mt-auto flex items-center justify-between gap-3 border-t border-line/70 pt-4">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Course format
                </p>
                <p className="truncate text-xs font-semibold text-ink">{modeLabel}</p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cobalt text-white shadow-accent transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </div>
          </div>
        </Link>

        {courseLink !== "/course-list" && (
          <WishlistButton
            courseId={course._id}
            className="absolute right-4 top-4 z-20 !border-line/70 !bg-card/95 shadow-sm backdrop-blur-md"
            onChanged={onWishlistChange}
          />
        )}
      </article>
    </div>
  );
}

export default CourseCard;
