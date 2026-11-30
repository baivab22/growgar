import { Link } from "react-router-dom";
import { ArrowUpRight } from "../common/Icons";

function CallToAction() {
  return (
    <section className="bg-paper px-4 pb-16 sm:px-8 md:px-16 lg:px-20">
      <div className="reveal relative mx-auto max-w-[1500px] overflow-hidden border border-ink bg-ink px-6 py-14 text-paper md:px-14 md:py-20" data-reveal>
        <div
          aria-hidden="true"
          className="absolute -right-24 -top-24 h-72 w-72 rounded-full border border-dashed border-paper/25"
        />
        <div
          aria-hidden="true"
          className="absolute bottom-6 right-10 h-32 w-32 rotate-12 border border-paper/15"
        />
        <span
          aria-hidden="true"
          className="absolute right-8 top-8 hidden h-24 w-24 animate-float items-center justify-center border border-ink bg-lime text-center font-mono text-xs font-semibold uppercase leading-tight tracking-[0.08em] text-ink md:flex"
        >
          Start
          <br />
          today
        </span>

        <div className="relative max-w-3xl">
          <p className="font-mono text-xs uppercase tracking-[0.1em] text-lime">
            03 / Your move
          </p>
          <h2 className="display mt-5 text-4xl font-semibold leading-[1.02] text-paper md:text-6xl">
            Your next skill starts with one lesson.
          </h2>
          <p className="mt-6 max-w-xl text-sm leading-relaxed text-paper/70 md:text-base">
            Pick a course, watch a lesson, take the quiz. No signup maze, no
            endless syllabus — just a clear path from curious to capable.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link to="/course-list" className="ui-btn ui-btn-primary">
              Browse courses <ArrowUpRight className="h-4 w-4" />
            </Link>
            <Link
              to="/verify-certificate"
              className="ui-btn border-paper/40 text-paper hover:border-paper hover:bg-paper hover:text-ink"
            >
              Verify a certificate
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export default CallToAction;
