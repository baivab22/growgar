import { Link } from "react-router-dom";
import { useCourses } from "../../context/CourseContext";
import { ArrowUpRight, Clock, Play } from "../common/Icons";
import SearchBar from "./SearchBar";

const words = ["Build", "Practice", "Repeat", "Ship", "Learn"];

function Ticker() {
  const items = [...words, ...words];
  return (
    <div className="overflow-hidden border-t border-cobalt/20 bg-ink py-2 text-paper">
      <div className="ticker-track flex w-max items-center gap-10 font-mono text-xs uppercase tracking-[0.1em]">
        {items.map((word, index) => (
          <span key={`${word}-${index}`} className="flex items-center gap-10">
            {word}
            <span className="text-lime">✳</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function FeaturedCourse({ course }) {
  if (!course) {
    return (
      <div className="relative rounded-card border border-line bg-card p-6 shadow-hard animate-float">
        <p className="eyebrow">Now teaching</p>
        <p className="display mt-8 text-3xl leading-tight text-ink">
          Your next course is being prepared.
        </p>
        <div className="mt-10 h-1 w-full bg-line" />
        <p className="mono mt-4 text-xs uppercase tracking-[0.08em] text-slate-500">
          Check back shortly
        </p>
      </div>
    );
  }

  return (
    <Link
      to={`/course/${course._id}`}
      className="course-surface group relative block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/40"
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <span className="eyebrow">Now teaching</span>
        <span className="mono text-xs uppercase tracking-[0.08em] text-slate-500">
          No. 01
        </span>
      </div>
      <div className="relative aspect-[4/3] overflow-hidden bg-paper">
        {course.courseThumbnail ? (
          <img
            src={course.courseThumbnail}
            alt=""
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <span className="display text-4xl text-ink/20">m.</span>
          </div>
        )}
        <span className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full border border-cobalt/20 bg-lime px-2.5 py-1 font-mono text-xs uppercase tracking-[0.08em] text-ink">
          <Play className="h-3 w-3" /> Free preview
        </span>
      </div>
      <div className="p-5">
        <h2 className="display text-2xl leading-snug text-ink transition-colors group-hover:text-cobalt">
          {course.courseTitle}
        </h2>
        <div className="mt-4 flex items-center justify-between border-t border-line pt-4">
          <span className="mono text-xs uppercase tracking-[0.08em] text-slate-500">
            {course.educator?.name || "Growgar educator"}
          </span>
          <ArrowUpRight className="h-5 w-5 text-accent transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </div>
      </div>
    </Link>
  );
}

function Hero() {
  const { allCourses } = useCourses();
  const featured = Array.isArray(allCourses) ? allCourses[0] : null;

  return (
    <section className="paper-grid relative overflow-hidden border-b border-line">
      <div
        aria-hidden="true"
        data-parallax="0.12"
        className="parallax absolute -right-24 top-24 h-72 w-72 rounded-full border border-cobalt/20"
      />
      <div
        aria-hidden="true"
        data-parallax="-0.08"
        className="parallax absolute right-10 top-40 h-40 w-40 rounded-full border border-dashed border-cobalt/25"
      />

      <div className="relative mx-auto grid max-w-[1500px] items-center gap-12 px-4 pb-16 pt-14 sm:px-8 md:grid-cols-[minmax(0,1.35fr)_minmax(300px,.65fr)] md:px-16 md:pb-24 md:pt-20 lg:px-20">
        <div className="max-w-3xl">
          <div className="reveal flex items-center gap-3" data-reveal="left">
            <span className="h-2 w-2 rounded-full bg-cobalt" />
            <p className="eyebrow">Growgar / Field guide 01</p>
            <span className="hidden h-px w-16 bg-ink/30 sm:block" />
            <p className="mono hidden text-xs uppercase tracking-[0.08em] text-slate-500 sm:block">
              Learn at your own pace
            </p>
          </div>

          <h1
            className="reveal display mt-7 text-home-heading-small font-semibold leading-[0.98] text-ink md:text-home-heading-large"
            data-reveal
            style={{ "--reveal-delay": "80ms" }}
          >
            Learn the <span className="relative whitespace-nowrap text-accent">work
              <svg
                aria-hidden="true"
                viewBox="0 0 220 18"
                preserveAspectRatio="none"
                className="absolute -bottom-2 left-0 h-3 w-full text-accent"
              >
                <path
                  d="M3 12c42-8 91-10 132-7 26 2 52 5 82 1"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            , not just the theory.
          </h1>

          <p
            className="reveal mt-8 max-w-xl text-base leading-relaxed text-slate-600 md:text-lg"
            data-reveal
            style={{ "--reveal-delay": "160ms" }}
          >
            Practical courses for people who build things. Watch the lessons,
            take the quiz, and walk away with something you can actually use.
          </p>

          <div
            className="reveal mt-9 max-w-2xl"
            data-reveal
            style={{ "--reveal-delay": "240ms" }}
          >
            <p className="mono mb-2 text-xs uppercase tracking-[0.1em] text-slate-500">
              Search the library
            </p>
            <SearchBar />
          </div>

          <div
            className="reveal mt-7 flex flex-wrap items-center gap-x-7 gap-y-3"
            data-reveal
            style={{ "--reveal-delay": "320ms" }}
          >
            <Link to="/course-list" className="ui-btn ui-btn-primary">
              Browse all courses <ArrowUpRight className="h-4 w-4" />
            </Link>
            <Link
              to="/verify-certificate"
              className="link-underline font-mono text-xs uppercase tracking-[0.08em] text-slate-600 hover:text-ink"
            >
              Verify a certificate <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div
            className="reveal mt-12 grid max-w-lg grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line shadow-hard-sm sm:grid-cols-3"
            data-reveal
            style={{ "--reveal-delay": "400ms" }}
          >
            {[
              { count: 100, suffix: "%", label: "Free to enroll" },
              { value: "Self-paced", label: "Learn on your time" },
              { value: "Verified", label: "Course certificate" },
            ].map(({ count, suffix, value, label }) => (
              <div key={label} className="bg-canvas px-4 py-4">
                <p
                  className="display text-lg text-ink"
                  data-count={count}
                  data-count-suffix={suffix}
                >
                  {count ? `0${suffix || ""}` : value}
                </p>
                <p className="mono mt-1 text-xs uppercase tracking-[0.08em] text-slate-500">
                  {label}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div
          className="reveal relative max-w-md justify-self-center md:justify-self-end md:max-w-none"
          data-reveal="right"
          style={{ "--reveal-delay": "180ms" }}
        >
          <div className="absolute -left-6 -top-6 z-10 flex h-20 w-20 rotate-[-12deg] items-center justify-center rounded-card border border-line bg-lime text-center shadow-hard">
            <span className="mono text-[11px] font-semibold uppercase leading-tight tracking-[0.08em] text-ink">
              Learn
              <br />
              by doing
            </span>
          </div>
          <FeaturedCourse course={featured} />
          <div className="mt-4 flex items-center justify-between font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
            <span className="flex items-center gap-2">
              <Clock className="h-3.5 w-3.5" /> Short, focused lessons
            </span>
            <span>Updated weekly</span>
          </div>
        </div>
      </div>
      <Ticker />
    </section>
  );
}

export default Hero;
