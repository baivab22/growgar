import { Link, NavLink, Outlet } from "react-router-dom";
import Navbar from "../../components/educator/Navbar";
import Sidebar from "../../components/educator/Sidebar";
import Footer from "../../components/educator/Footer";
import ErrorState from "../../components/common/ErrorState";
import Loading from "../../components/students/Loading";
import { useAuth } from "../../context/AuthContext";

const mobileLinks = [
  { name: "Dashboard", path: "/educator" },
  { name: "Add Course", path: "/educator/add-course" },
  { name: "My Courses", path: "/educator/my-courses" },
  { name: "Students", path: "/educator/student-enrolled" },
  { name: "Profile", path: "/profile" },
];

function Educator() {
  const { isEducator, loading } = useAuth();

  if (loading) return <Loading label="Checking your account..." />;

  if (!isEducator) {
    return (
      <div className="min-h-screen bg-paper">
        <Navbar />
        <div className="ui-page">
          <ErrorState
            title="Course studio access required"
            message="Sign up as a mentor, or become an educator from your account menu, to open the studio. Admins can access it too."
            onRetry={() => window.location.reload()}
            retryLabel="Refresh"
            backTo="/"
            backLabel="Back to site"
          />
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-paper text-slate-900">
      <Navbar />
      <nav
        aria-label="Educator navigation"
        className="flex gap-2 overflow-x-auto border-b border-ink/15 bg-canvas px-4 py-2 md:hidden"
      >
        {mobileLinks.map((link) => (
          <NavLink
            key={link.path}
            to={link.path}
            end={link.path === "/educator"}
            className={({ isActive }) =>
              `shrink-0 border px-3 py-1.5 font-mono text-xs font-semibold uppercase tracking-[0.08em] transition ${
                isActive
                  ? "border-ink bg-ink text-paper"
                  : "border-ink/20 bg-card text-slate-600 hover:border-ink hover:text-ink"
              }`
            }
          >
            {link.name}
          </NavLink>
        ))}
        <Link
          to="/"
          className="shrink-0 border border-ink/20 bg-card px-3 py-1.5 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-slate-600 hover:border-ink hover:text-ink"
        >
          Site
        </Link>
      </nav>
      <div className="flex flex-1">
        <Sidebar />
        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
      <Footer />
    </div>
  );
}

export default Educator;
