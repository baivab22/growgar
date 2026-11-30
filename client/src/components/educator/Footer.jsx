import { Link } from "react-router-dom";
import { ArrowUpRight } from "../common/Icons";
import { assets } from "../../assets/assets";

function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-line bg-paper px-6 py-5 text-ink md:px-10">
      <div className="mx-auto flex max-w-7xl flex-col-reverse items-center justify-between gap-3 md:flex-row">
        <div className="flex items-center gap-3">
          <img
            src={assets.growgarLogo}
            alt="Growgar"
            className="brand-logo h-10 w-auto"
          />
          <span className="hidden h-5 w-px bg-line md:block" />
          <p className="text-center font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
            &copy; {currentYear} Growgar. All rights reserved.
          </p>
        </div>
        <div className="flex items-center gap-5">
          <Link
            to="/course-list"
            className="link-underline font-mono text-xs uppercase tracking-[0.08em] text-slate-600 hover:text-cobalt"
          >
            Browse courses <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
