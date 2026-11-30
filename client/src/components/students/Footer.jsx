import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { useAuth } from "../../context/AuthContext";
import { ArrowUpRight, Mail } from "../common/Icons";
import { assets } from "../../assets/assets";

const companyLinks = [
  { label: "Home", to: "/" },
  { label: "Explore courses", to: "/course-list" },
  { label: "My enrollments", to: "/my-enrollments", studentOnly: true },
  { label: "Live classes", to: "/live-classes", studentOnly: true },
  { label: "My certificates", to: "/certificates", studentOnly: true },
  { label: "Verify certificate", to: "/verify-certificate" },
];

function Footer() {
  const currentYear = new Date().getFullYear();
  const { isStudent } = useAuth();
  const [email, setEmail] = useState("");
  const visibleLinks = companyLinks.filter(
    (link) => !link.studentOnly || isStudent
  );

  const handleSubscribe = (event) => {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      toast.error("Please enter your email address");
      return;
    }
    toast.success(`Thanks for subscribing, ${trimmedEmail}!`);
    setEmail("");
  };

  return (
    <footer className="border-t border-line bg-paper px-4 text-ink sm:px-8 md:px-16 lg:px-20">
      <div className="mx-auto max-w-[1500px] py-14 md:py-16">
        <div className="grid gap-12 border-b border-line pb-12 md:grid-cols-[1.2fr_.7fr_1fr]">
          <div>
            <Link to="/" className="inline-flex items-center" aria-label="Growgar home">
              <img
                src={assets.growgarLogo}
                alt="Growgar"
                className="brand-logo h-14 w-auto"
              />
            </Link>
            <p className="mt-5 max-w-xs text-sm leading-relaxed text-slate-600">
              Practical online courses for people who would rather build than
              browse. Learn the work, then prove it.
            </p>
            <p className="mono mt-6 text-xs uppercase tracking-[0.08em] text-slate-500">
              Made for curious people
            </p>
          </div>

          <div>
            <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.1em] text-cobalt">
              Site map
            </h2>
            <ul className="mt-5 grid gap-3">
              {visibleLinks.map(({ label, to }) => (
                <li key={to}>
                  <Link
                    to={to}
                    className="link-underline text-sm text-slate-600 transition-colors hover:text-cobalt"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.1em] text-cobalt">
              Notes from Growgar
            </h2>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-slate-600">
              Occasional emails about new courses, practical learning, and
              things worth building. No noise.
            </p>
            <form onSubmit={handleSubscribe} className="mt-5 flex rounded-full border border-line bg-canvas p-1">
              <label htmlFor="newsletter-email" className="sr-only">
                Email address
              </label>
              <span className="flex items-center pl-3 pr-2 text-cobalt">
                <Mail className="h-4 w-4" />
              </span>
              <input
                id="newsletter-email"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className="min-w-0 flex-1 bg-transparent px-2 py-3 text-sm text-ink outline-none placeholder:text-slate-500"
              />
              <button
                type="submit"
                aria-label="Subscribe"
                className="flex items-center gap-2 rounded-full bg-lime px-4 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-ink transition-colors hover:bg-cobalt hover:text-white"
              >
                Join <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>

        <div className="flex flex-col gap-3 pt-6 font-mono text-xs uppercase tracking-[0.08em] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>&copy; {currentYear} Growgar. All rights reserved.</p>
          <p>Learn · Build · Repeat</p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
