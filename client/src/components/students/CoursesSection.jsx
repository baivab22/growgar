import { Link } from "react-router-dom";
import { useCourses } from "../../context/CourseContext";
import CourseCard from "./CourseCard";
import { ArrowUpRight } from "../common/Icons";

function CoursesSection() {
  const { allCourses, loading } = useCourses();
  const courses = Array.isArray(allCourses) ? allCourses.slice(0, 4) : [];

  return (
    <section className="border-b border-line bg-paper px-4 py-16 sm:px-8 md:px-16 lg:px-20">
      <div className="mx-auto max-w-[1500px]">
        <div
          className="reveal flex flex-col gap-6 md:flex-row md:items-end md:justify-between"
          data-reveal
        >
          <div className="max-w-2xl">
            <p className="eyebrow">01 / The library</p>
            <h2 className="display mt-4 text-4xl font-semibold leading-tight text-ink md:text-5xl">
              Field-tested courses for people who build things.
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-slate-600 md:text-base">
            No filler, no endless theory. Each course is structured around a real
            outcome — with lessons you can finish in a sitting and a quiz that
            proves you learned it.
          </p>
        </div>

        {loading ? (
          <div
            role="status"
            aria-live="polite"
            className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
          >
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
            <span className="sr-only">Loading courses…</span>
          </div>
        ) : courses.length > 0 ? (
          <div data-stagger className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((course, index) => (
              <CourseCard course={course} key={course._id} index={index} />
            ))}
          </div>
        ) : (
          <div className="mt-12 border border-dashed border-ink/30 bg-canvas p-12 text-center">
            <p className="display text-2xl text-ink">The shelf is quiet.</p>
            <p className="mt-2 text-sm text-slate-600">
              New courses are being prepared. Check back soon.
            </p>
          </div>
        )}

        <div className="mt-12 flex items-center justify-between border-t border-ink pt-5">
          <p className="mono text-xs uppercase tracking-[0.08em] text-slate-500">
            {courses.length ? `${courses.length} courses in rotation` : "More soon"}
          </p>
          <Link
            to="/course-list"
            className="link-underline font-mono text-xs font-semibold uppercase tracking-[0.08em] text-ink hover:text-accent"
          >
            View the full library <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

export default CoursesSection;
