import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Bell,
  BookOpenCheck,
  Bot,
  Briefcase,
  FileSearch,
  GitCompare,
  Layers,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  Moon,
  Search,
  Sun,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/services/api";
import { cn } from "@/utils/cn";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/copilot", label: "AI Copilot", icon: Bot, badge: "RAG" },
  { to: "/resume", label: "Resume Analyzer", icon: FileSearch },
  { to: "/jobs", label: "Job Analyzer", icon: Briefcase },
  { to: "/gap-analysis", label: "Skill Gap Analysis", icon: GitCompare },
  { to: "/courses", label: "Recommended Courses", icon: BookOpenCheck },
  { to: "/roadmap", label: "Learning Roadmap", icon: Map },
  { to: "/skills", label: "Skill Profile", icon: Layers },
  { to: "/analytics", label: "Readiness Analytics", icon: BarChart3 },
];

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains("dark"));
  const [ragHealthy, setRagHealthy] = useState<boolean | null>(null);

  useEffect(() => {
    api.health()
      .then(() => setRagHealthy(true))
      .catch(() => setRagHealthy(false));
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    document.documentElement.classList.toggle("dark", nextDark);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    if (q.includes("resume") || q.includes("pdf")) navigate("/resume");
    else if (q.includes("job") || q.includes("role")) navigate("/jobs");
    else if (q.includes("gap") || q.includes("missing")) navigate("/gap-analysis");
    else if (q.includes("course")) navigate("/courses");
    else if (q.includes("road") || q.includes("week")) navigate("/roadmap");
    else if (q.includes("analytic") || q.includes("chart")) navigate("/analytics");
    else navigate(`/courses?q=${encodeURIComponent(searchQuery.trim())}`);
    setSearchQuery("");
  };

  const initials = (user?.full_name || "ST")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const SidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200/70 dark:border-white/10">
        <Link to="/" onClick={() => setMobileOpen(false)}>
          <BrandLogo />
        </Link>
        <button
          type="button"
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:text-white"
          onClick={() => setMobileOpen(false)}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        {NAV_ITEMS.map(({ to, label, icon: Icon, badge }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              cn(
                "flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all",
                isActive
                  ? "bg-gradient-to-r from-cyan-500/20 to-purple-500/15 text-cyan-400 border border-cyan-400/25 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white border border-transparent"
              )
            }
          >
            <span className="flex items-center gap-3 min-w-0">
              <Icon className="h-4.5 w-4.5 shrink-0" />
              <span className="truncate">{label}</span>
            </span>
            {badge && (
              <span className="rounded-md border border-purple-400/35 bg-purple-500/15 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-purple-300">
                {badge}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-slate-200/70 dark:border-white/10 p-3 space-y-2">
        {user?.is_demo && (
          <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 px-3 py-2 text-[11px] text-purple-300">
            Demo Mode Active — Sample Data Loaded
          </div>
        )}
        <div className="flex items-center justify-between gap-2 rounded-xl bg-white/5 border border-white/10 p-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-purple-600 text-xs font-bold text-white">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                {user?.full_name}
              </p>
              <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                {user?.target_role}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate("/");
            }}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
            title="Log out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-grid">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col border-r border-slate-200/70 dark:border-white/10 bg-white/80 dark:bg-[#070b18]/90 backdrop-blur-xl">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="relative flex h-full w-68 max-w-[82vw] flex-col bg-white dark:bg-[#070b18] border-r border-white/10 shadow-2xl">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        {/* Top Navbar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200/70 dark:border-white/10 bg-white/75 dark:bg-[#070b18]/75 backdrop-blur-xl px-4 sm:px-6">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-xl border border-white/10 p-2 text-slate-500 dark:text-slate-300"
            >
              <Menu className="h-5 w-5" />
            </button>
            <form onSubmit={handleSearch} className="relative w-full hidden sm:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search skills, courses, roles..."
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-slate-900/60 py-2 pl-9 pr-4 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-cyan-400/50 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
              />
            </form>
          </div>

          <div className="flex items-center gap-2.5">
            {ragHealthy !== null && (
              <Link
                to="/copilot"
                className={cn(
                  "hidden md:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                  ragHealthy
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/15"
                    : "border-rose-500/30 bg-rose-500/10 text-rose-400"
                )}
                title="Live Backend & RAG Engine Status"
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", ragHealthy ? "bg-emerald-400" : "bg-rose-400")} />
                {ragHealthy ? "RAG Online" : "API Offline"}
              </Link>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 p-2 text-slate-600 dark:text-slate-300 hover:border-cyan-400/40 hover:text-cyan-400 transition-colors"
              title="Toggle theme"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifications((v) => !v)}
                className="relative rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 p-2 text-slate-600 dark:text-slate-300 hover:border-cyan-400/40 hover:text-cyan-400 transition-colors"
                title="Notifications"
              >
                <Bell className="h-4 w-4" />
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-cyan-400" />
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-72 glass-card p-3 space-y-2 z-50 border border-white/15">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-semibold text-white">AI Insights</span>
                    <button
                      type="button"
                      className="text-[10px] text-cyan-400"
                      onClick={() => setShowNotifications(false)}
                    >
                      Close
                    </button>
                  </div>
                  <div className="rounded-xl bg-cyan-500/10 border border-cyan-500/20 p-2.5 text-xs text-slate-200">
                    Tip: Mark completed courses to automatically add mastered skills and boost your readiness score.
                  </div>
                  <div className="rounded-xl bg-purple-500/10 border border-purple-500/20 p-2.5 text-xs text-slate-200">
                    Target role: <strong>{user?.target_role}</strong>. Visit Skill Gap Analysis to inspect semantic matches.
                  </div>
                </div>
              )}
            </div>

            <Link
              to="/skills"
              className="hidden sm:flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 hover:border-cyan-400/35 transition-colors"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                {user?.full_name.split(" ")[0]}
              </span>
            </Link>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
