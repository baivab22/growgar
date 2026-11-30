import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import {
  ArrowUpRight,
  Book,
  Grid,
  Plus,
  User,
  Users,
} from "../common/Icons";

function Sidebar() {
  const { isEducator } = useAuth();
  const location = useLocation();

  const menuItems = [
    { name: "Dashboard", path: "/educator", icon: Grid },
    { name: "Add course", path: "/educator/add-course", icon: Plus },
    { name: "My courses", path: "/educator/my-courses", icon: Book },
    { name: "Enrolled students", path: "/educator/student-enrolled", icon: Users },
    { name: "My profile", path: "/profile", icon: User },
  ];

  if (!isEducator) return null;

  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-ink/15 bg-canvas py-6 md:flex">
      <div className="px-5 pb-6">
        <p className="font-mono text-xs uppercase tracking-[0.1em] text-accent">
          Studio / Growgar
        </p>
        <p className="display mt-2 text-xl font-semibold text-ink">Educator</p>
      </div>

      <nav aria-label="Educator navigation" className="flex flex-col gap-1 px-3">
        {menuItems.map((item, index) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === "/educator"}
            className={({ isActive }) =>
              `group flex items-center justify-between border px-3 py-3 transition-colors ${
                isActive
                  ? "border-ink bg-ink text-paper"
                  : "border-transparent text-slate-600 hover:border-ink/20 hover:bg-card hover:text-ink"
              }`
            }
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="font-mono text-xs opacity-60">
                {String(index + 1).padStart(2, "0")}
              </span>
              <item.icon className="h-4 w-4 shrink-0" />
              <span className="truncate text-sm font-medium">{item.name}</span>
            </span>
            <ArrowUpRight
              className={`h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
                location.pathname === item.path ? "text-lime" : "opacity-40"
              }`}
            />
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto px-5 pt-8">
        <div className="border border-ink/20 bg-card p-4">
          <p className="font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
            Studio note
          </p>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Publish only when you're ready. Drafts stay out of the student catalog.
          </p>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
