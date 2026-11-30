import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useCourses } from "../../context/CourseContext";
import { calculateRatings } from "../../utils/courseHelpers";
import CourseCard from "./CourseCard";
import { ArrowUpRight, Book, Star, Users } from "../common/Icons";

const ratingOf = (course) => {
  const value = Number(course?.ratingAverage);
  return Number.isFinite(value) && value > 0 ? value : calculateRatings(course);
};

const reviewsOf = (course) =>
  Number(course?.ratingCount) ||
  (Array.isArray(course?.courseRatings) ? course.courseRatings.length : 0);

const learnersOf = (course) =>
  Number(course?.enrollmentCount) ||
  (Array.isArray(course?.enrolledStudents) ? course.enrolledStudents.length : 0);

const createdOf = (course) => {
  const time = Date.parse(course?.createdAt || "");
  return Number.isFinite(time) ? time : 0;
};

const priceOf = (course) => {
  const price = Math.max(0, Number(course?.coursePrice) || 0);
  const discount = Math.min(100, Math.max(0, Number(course?.discount) || 0));
  return price * (1 - discount / 100);
};

const initialsOf = (name) =>
  String(name || "Growgar educator")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "G";

function CollectionSection({ collection }) {
  return (
    <section className="border-b border-line bg-paper px-4 py-14 sm:px-8 md:px-16 lg:px-20">
      <div className="mx-auto max-w-[1500px]">
        <div
          className="reveal flex flex-col gap-4 md:flex-row md:items-end md:justify-between"
          data-reveal
        >
          <div className="max-w-2xl">
            <p className="eyebrow">{collection.eyebrow}</p>
            <h2 className="display mt-3 text-3xl font-semibold leading-tight text-ink md:text-4xl">
              {collection.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 md:text-base">
              {collection.description}
            </p>
          </div>
          <Link
            to={collection.link}
            className="link-underline mono text-xs font-semibold uppercase tracking-[0.08em] text-ink hover:text-accent"
          >
            View all <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>

        <div
          data-stagger
          className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          {collection.courses.map((course, index) => (
            <CourseCard
              key={course?._id || `${collection.id}-${index}`}
              course={course}
              index={index}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

function HomeCollections() {
  const { allCourses, loading } = useCourses();
  const courses = useMemo(
    () => (Array.isArray(allCourses) ? allCourses : []),
    [allCourses]
  );

  const collections = useMemo(() => {
    const byFeatured = [...courses].sort(
      (a, b) =>
        Number(Boolean(b?.isFeatured || b?.featured)) -
          Number(Boolean(a?.isFeatured || a?.featured)) ||
        ratingOf(b) - ratingOf(a) ||
        reviewsOf(b) - reviewsOf(a)
    );
    const byPopular = [...courses].sort(
      (a, b) =>
        reviewsOf(b) - reviewsOf(a) ||
        learnersOf(b) - learnersOf(a) ||
        ratingOf(b) - ratingOf(a)
    );
    const byBestSelling = [...courses].sort(
      (a, b) =>
        learnersOf(b) * priceOf(b) - learnersOf(a) * priceOf(a) ||
        learnersOf(b) - learnersOf(a)
    );
    const byRecent = [...courses].sort((a, b) => createdOf(b) - createdOf(a));

    return [
      {
        id: "featured",
        eyebrow: "02 / Editor's picks",
        title: "Featured courses",
        description: "Strong ratings and thoughtful reviews, picked to get you started.",
        link: "/course-list?sort=featured",
        courses: byFeatured.slice(0, 4),
      },
      {
        id: "popular",
        eyebrow: "03 / Most reviewed",
        title: "Popular courses",
        description: "The courses learners talk about most, ranked by reviews and reach.",
        link: "/course-list?sort=popular",
        courses: byPopular.slice(0, 4),
      },
      {
        id: "best-selling",
        eyebrow: "04 / Learner favourites",
        title: "Best-selling courses",
        description: "Proven picks with the biggest classrooms on Growgar.",
        link: "/course-list?sort=popular",
        courses: byBestSelling.slice(0, 4),
      },
      {
        id: "recent",
        eyebrow: "05 / Fresh off the press",
        title: "Recently added courses",
        description: "The newest lessons to land in the library.",
        link: "/course-list?sort=newest",
        courses: byRecent.slice(0, 4),
      },
    ].filter((collection, index, all) => {
      // Avoid stacking four identical grids when the catalog is small.
      const signature = collection.courses.map((course) => course?._id).join("|");
      return (
        signature.length > 0 &&
        all.findIndex((item) => item.courses.map((course) => course?._id).join("|") === signature) === index
      );
    });
  }, [courses]);

  const instructors = useMemo(() => {
    const grouped = new Map();
    courses.forEach((course) => {
      const educator = course?.educator;
      const id =
        typeof educator === "string"
          ? educator
          : educator?._id || educator?.id || educator?.name;
      if (!id) return;
      const isObject = typeof educator === "object" && educator !== null;
      const name =
        typeof educator === "string"
          ? educator
          : educator?.name || "Growgar educator";
      const imageUrl = isObject && educator.imageUrl ? String(educator.imageUrl) : "";
      const bio = isObject && educator.bio ? String(educator.bio) : "";

      if (!grouped.has(id)) {
        grouped.set(id, {
          id,
          name,
          imageUrl,
          bio,
          courseCount: 0,
          learners: 0,
          ratingSum: 0,
          reviewCount: 0,
        });
      }
      const entry = grouped.get(id);
      entry.courseCount += 1;
      entry.learners += learnersOf(course);
      entry.ratingSum += ratingOf(course) * reviewsOf(course);
      entry.reviewCount += reviewsOf(course);
    });

    return [...grouped.values()]
      .map((entry) => ({
        ...entry,
        rating: entry.reviewCount
          ? +(entry.ratingSum / entry.reviewCount).toFixed(1)
          : 0,
      }))
      .sort(
        (a, b) =>
          b.courseCount - a.courseCount ||
          b.learners - a.learners ||
          b.rating - a.rating
      )
      .slice(0, 4);
  }, [courses]);

  if (loading && courses.length === 0) {
    return (
      <section className="border-b border-line bg-paper px-4 py-14 sm:px-8 md:px-16 lg:px-20">
        <div className="mx-auto max-w-[1500px]" role="status" aria-live="polite">
          <div className="h-3 w-32 animate-pulse bg-paper" />
          <div className="mt-4 h-9 w-2/3 max-w-md animate-pulse bg-paper" />
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="border border-line bg-card p-3">
                <div className="aspect-[4/3] animate-pulse bg-paper" />
                <div className="space-y-3 p-3">
                  <div className="h-3 w-1/2 animate-pulse bg-paper" />
                  <div className="h-5 w-3/4 animate-pulse bg-paper" />
                  <div className="h-3 w-2/3 animate-pulse bg-paper" />
                </div>
              </div>
            ))}
          </div>
          <span className="sr-only">Loading course collections…</span>
        </div>
      </section>
    );
  }

  if (courses.length === 0) return null;

  return (
    <>
      {collections.map((collection) => (
        <CollectionSection key={collection.id} collection={collection} />
      ))}

      {instructors.length > 0 && (
        <section className="border-b border-line bg-canvas px-4 py-14 sm:px-8 md:px-16 lg:px-20">
          <div className="mx-auto max-w-[1500px]">
            <div
              className="reveal flex flex-col gap-4 md:flex-row md:items-end md:justify-between"
              data-reveal
            >
              <div className="max-w-2xl">
                <p className="eyebrow">06 / The people behind it</p>
                <h2 className="display mt-3 text-3xl font-semibold leading-tight text-ink md:text-4xl">
                  Top instructors
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 md:text-base">
                  Educators whose classes keep learners coming back.
                </p>
              </div>
              <Link
                to="/course-list"
                className="link-underline mono text-xs font-semibold uppercase tracking-[0.08em] text-ink hover:text-accent"
              >
                Browse all <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {instructors.map((instructor) => (
                <Link
                  key={instructor.id}
                  to={`/course-list?instructor=${encodeURIComponent(instructor.id)}`}
                  className="course-surface flex h-full flex-col p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
                >
                  <div className="flex items-start gap-3">
                    {instructor.imageUrl ? (
                      <img
                        src={instructor.imageUrl}
                        alt=""
                        loading="lazy"
                        className="h-12 w-12 shrink-0 rounded-full border-2 border-cobalt/15 object-cover"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-lime font-display text-sm font-semibold text-cobalt"
                      >
                        {initialsOf(instructor.name)}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="display truncate text-lg text-ink">{instructor.name}</p>
                      <p className="mono mt-1 text-xs uppercase tracking-[0.08em] text-accent">
                        Growgar educator
                      </p>
                      {instructor.bio && (
                        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500">
                          {instructor.bio}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="mono mt-6 grid grid-cols-3 gap-px border border-line bg-line text-center">
                    <span className="bg-card px-2 py-3">
                      <Book className="mx-auto h-4 w-4 text-slate-500" />
                      <span className="mt-2 block text-sm font-semibold text-ink">
                        {instructor.courseCount}
                      </span>
                      <span className="mt-1 block text-[10px] uppercase tracking-[0.08em] text-slate-500">
                        Courses
                      </span>
                    </span>
                    <span className="bg-card px-2 py-3">
                      <Users className="mx-auto h-4 w-4 text-slate-500" />
                      <span className="mt-2 block text-sm font-semibold text-ink">
                        {instructor.learners}
                      </span>
                      <span className="mt-1 block text-[10px] uppercase tracking-[0.08em] text-slate-500">
                        Learners
                      </span>
                    </span>
                    <span className="bg-card px-2 py-3">
                      <Star className="mx-auto h-4 w-4 text-slate-500" />
                      <span className="mt-2 block text-sm font-semibold text-ink">
                        {instructor.rating}
                      </span>
                      <span className="mt-1 block text-[10px] uppercase tracking-[0.08em] text-slate-500">
                        Rating
                      </span>
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}

export default HomeCollections;
