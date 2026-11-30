import { Link } from "react-router-dom";
import { authPath } from "../../utils/authHelpers";
import Footer from "../../components/students/Footer";
import {
  ArrowRight,
  ArrowUpRight,
  Book,
  Check,
  Star,
  Trend,
  Users,
  Video,
} from "../../components/common/Icons";

const instructorSignupPath = authPath("signup", {
  role: "instructor",
  redirect: "/teach",
});

const benefits = [
  {
    icon: Book,
    title: "Teach what you know",
    text: "Turn the work you already do into a practical course learners can follow.",
  },
  {
    icon: Users,
    title: "Reach curious learners",
    text: "Your course meets students who want to build, not just browse.",
  },
  {
    icon: Trend,
    title: "Grow with every cohort",
    text: "Improve lessons with real questions and keep your material useful.",
  },
];

const steps = [
  ["01", "Plan", "Pick one outcome and outline the lessons that get learners there."],
  ["02", "Build", "Record short, focused videos and add a quiz to check understanding."],
  ["03", "Publish", "Share your course with the Growgar community and keep iterating."],
];

function TeachPage() {
  return (
    <>
      <div className="ui-page">
        <header className="border-b border-ink/20 pb-10">
          <p className="eyebrow">Growgar / Teaching</p>
          <h1 className="display mt-3 max-w-3xl text-4xl font-semibold leading-tight text-ink md:text-6xl">
            Become an Instructor
          </h1>
          <p className="ui-subtitle max-w-2xl text-base">
            Bring your experience to learners who would rather build than
            browse. Create a course once, then improve it with every cohort.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link to={instructorSignupPath} className="ui-btn ui-btn-primary py-3">
              Start teaching today <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/course-list" className="ui-btn ui-btn-ghost py-3">
              Explore courses <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
          <p className="mt-4 max-w-xl text-sm text-slate-600">
            You'll land on the sign-up page with Instructor already selected. If
            you already have an account, switch to Log in there.
          </p>
        </header>

        <section className="grid gap-4 border-b border-line py-10 sm:grid-cols-3">
          {[
            ["50k+", "Learners on Growgar"],
            ["4.8 / 5", "Average course rating"],
            ["You set it", "Teaching schedule"],
          ].map(([value, label]) => (
            <div key={label} className="ui-card p-5">
              <p className="display text-3xl font-semibold text-ink">{value}</p>
              <p className="mono mt-2 text-xs uppercase tracking-[0.08em] text-slate-600">
                {label}
              </p>
            </div>
          ))}
        </section>

        <section className="py-12">
          <p className="eyebrow">Why teach here</p>
          <h2 className="ui-title mt-2">A course that stays useful</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {benefits.map((benefit) => (
              <article key={benefit.title} className="ui-card p-5">
                <span className="flex h-10 w-10 items-center justify-center border border-ink/20 bg-lime text-ink">
                  <benefit.icon className="h-5 w-5" />
                </span>
                <h3 className="display mt-4 text-xl font-semibold text-ink">
                  {benefit.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {benefit.text}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="border-t border-line py-12">
          <p className="eyebrow">How it works</p>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {steps.map(([number, title, text]) => (
              <article key={number} className="ui-card p-5">
                <p className="mono text-xs font-bold tracking-[0.1em] text-accent">
                  {number}
                </p>
                <h3 className="display mt-3 text-xl font-semibold text-ink">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {text}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="ui-card mt-2 flex flex-wrap items-center justify-between gap-5 p-6 md:p-8">
          <div>
            <p className="eyebrow flex items-center gap-2">
              <Star className="h-4 w-4" /> Your first course starts here
            </p>
            <h2 className="display mt-2 text-2xl font-semibold text-ink md:text-3xl">
              Join the instructor community
            </h2>
            <p className="mt-2 flex items-center gap-2 text-sm text-slate-600">
              <Video className="h-4 w-4 shrink-0" /> Share what you know, on
              your own schedule.
            </p>
          </div>
          <Link to={instructorSignupPath} className="ui-btn ui-btn-primary py-3">
            Get started <ArrowRight className="h-4 w-4" />
          </Link>
        </section>

        <p className="mt-4 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
          <Check className="h-3.5 w-3.5" /> Student and instructor accounts only
        </p>
      </div>
      <Footer />
    </>
  );
}

export default TeachPage;
