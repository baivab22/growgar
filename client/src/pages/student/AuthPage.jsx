import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import AuthForm from "../../components/common/AuthForm";
import { ArrowUpRight, Book, Layers, Users } from "../../components/common/Icons";
import { authPath, safeRedirect } from "../../utils/authHelpers";
import { assets } from "../../assets/assets";

const highlights = [
  {
    icon: Book,
    title: "Practical by design",
    description: "Courses built around real work, not just theory.",
  },
  {
    icon: Users,
    title: "Learn with people",
    description: "Ask questions, share work and grow with a community.",
  },
  {
    icon: Layers,
    title: "Progress that sticks",
    description: "Pick up exactly where you left off, on any device.",
  },
];

export default function AuthPage({ mode = "signup" }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const roleParam =
    searchParams.get("role") === "instructor" ? "instructor" : "student";
  const redirect = safeRedirect(searchParams.get("redirect"));
  const [role, setRole] = useState(roleParam);
  const isSignUp = mode === "signup";

  useEffect(() => {
    setRole(roleParam);
  }, [roleParam]);

  const handleSuccess = () => {
    // Signup never reaches this handler; it hands off to the login page first.
    navigate(redirect || "/", { replace: true });
  };

  const switchTo = (nextMode) =>
    navigate(
      authPath(nextMode, {
        redirect,
        role: nextMode === "signup" ? role : undefined,
      }),
      { replace: true }
    );

  return (
    <main className="paper-grid min-h-[calc(100vh-72px)]">
      <div className="mx-auto grid w-full max-w-[1400px] lg:min-h-[calc(100vh-72px)] lg:grid-cols-[1.05fr_.95fr]">
        <aside className="relative hidden flex-col justify-between overflow-hidden bg-ink p-10 text-paper xl:p-14 lg:flex">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full border border-paper/10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full border border-lime/20"
          />

          <div className="relative">
            <Link to="/" aria-label="Growgar home" className="inline-flex items-center">
              <img src={assets.growgarLogo} alt="Growgar" className="brand-logo-inverse h-11 w-auto" />
            </Link>

            <p className="mono mt-14 text-xs uppercase tracking-[0.12em] text-lime">
              Your account
            </p>
            <h2 className="display mt-4 max-w-lg text-4xl font-semibold leading-[1.1] xl:text-5xl">
              Learn the work,
              <br />
              not just the theory.
            </h2>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-paper/70">
              One place to find your next skill, meet your people and keep building.
            </p>

            <ul className="mt-12 space-y-6">
              {highlights.map((item) => (
                <li key={item.title} className="flex items-start gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-card border border-lime/40 bg-lime/10 text-lime">
                    <item.icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-semibold">{item.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-paper/65">
                      {item.description}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative mt-12 border-t border-paper/15 pt-6">
            <p className="mono text-xs uppercase tracking-[0.12em] text-lime">
              Learn · Build · Repeat
            </p>
            <p className="mt-2 text-sm text-paper/65">
              A practical home for people who make things.
            </p>
          </div>
        </aside>

        <section className="flex items-center justify-center px-4 py-10 sm:px-8 sm:py-14">
          <div className="w-full max-w-[440px]">
            <div className="mb-8 flex items-center justify-between lg:hidden">
              <Link to="/" aria-label="Growgar home" className="inline-flex items-center">
                <img
                  src={assets.growgarLogo}
                  alt="Growgar"
                  className="brand-logo h-10 w-auto"
                />
              </Link>
              <Link
                to="/"
                className="link-underline font-mono text-xs uppercase tracking-[0.08em] text-slate-600 hover:text-cobalt"
              >
                Back to site <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="ui-card p-6 shadow-hard sm:p-8">
              <p className="eyebrow">
                Account / {isSignUp ? "Create account" : "Welcome back"}
              </p>
              <h1 className="display mt-2 text-3xl font-semibold text-ink sm:text-4xl">
                {isSignUp ? "Start building today." : "Good to see you again."}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {isSignUp
                  ? "Choose how you want to use Growgar. You'll log in after your account is created."
                  : "Sign in to pick up right where you left off."}
              </p>

              <div className="mt-7">
                <AuthForm
                  mode={mode}
                  onModeChange={switchTo}
                  role={role}
                  onRoleChange={setRole}
                  onSuccess={handleSuccess}
                  idPrefix="page-auth"
                />
              </div>
            </div>

            <p className="mt-6 text-center text-xs text-slate-500">
              Prefer to browse first?{" "}
              <Link
                to="/course-list"
                className="link-underline font-semibold text-cobalt"
              >
                Explore courses <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
