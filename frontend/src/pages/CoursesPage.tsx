import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BookOpenCheck, Bookmark, Clock, Loader2, Search, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { CourseCard } from "@/components/CourseCard";
import { EmptyState } from "@/components/EmptyState";
import { SkillBadge } from "@/components/SkillBadge";
import { api } from "@/services/api";
import type { CourseItem } from "@/types";

export function CoursesPage() {
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<"recommended" | "catalog" | "bookmarked">("recommended");
  const [recommended, setRecommended] = useState<CourseItem[]>([]);
  const [catalog, setCatalog] = useState<CourseItem[]>([]);
  const [skippedSkills, setSkippedSkills] = useState<string[]>([]);
  const [hoursSaved, setHoursSaved] = useState(0);
  const [targetRole, setTargetRole] = useState("");
  const [level, setLevel] = useState("All");
  const [price, setPrice] = useState("All");
  const [provider, setProvider] = useState("All");
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    try {
      const [recRes, catRes] = await Promise.all([
        api.getRecommendedCourses({ level, price, provider }),
        api.getCatalog(),
      ]);
      setRecommended(recRes.recommendations);
      setSkippedSkills(recRes.matched_skills_skipped);
      setHoursSaved(recRes.hours_saved);
      setTargetRole(recRes.target_role);
      setCatalog(catRes);
    } catch (err: any) {
      toast.error(err.message || "Failed to load courses.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [level, price, provider]);

  const handleBookmark = async (courseId: number) => {
    try {
      const res = await api.toggleBookmark(courseId);
      toast.success(res.is_bookmarked ? "Course bookmarked" : "Bookmark removed");
      loadData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleStatus = async (courseId: number, status: "not_started" | "in_progress" | "completed") => {
    try {
      const res = await api.updateProgress({ course_id: courseId, status });
      if (status === "completed") {
        toast.success(
          res.skills_added_to_profile.length
            ? `Completed! Added ${res.skills_added_to_profile.join(", ")} to your skill profile.`
            : "Course marked as completed!"
        );
      } else {
        toast.success("Progress updated.");
      }
      loadData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const providers = ["All", ...Array.from(new Set(catalog.map((c) => c.provider))).sort()];

  const activeList = (
    tab === "recommended"
      ? recommended
      : tab === "bookmarked"
      ? catalog.filter((c) => c.is_bookmarked)
      : catalog
  ).filter((c) => {
    if (level !== "All" && c.level !== level) return false;
    if (price !== "All" && c.price_category !== price) return false;
    if (provider !== "All" && c.provider !== provider) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        c.title.toLowerCase().includes(q) ||
        c.provider.toLowerCase().includes(q) ||
        c.skills_taught.some((s) => s.toLowerCase().includes(q))
      );
    }
    return true;
  });

  if (loading) {
    return (
      <div className="flex h-80 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Personalized Course Engine
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Targeted recommendations for <strong className="text-cyan-400">{targetRole}</strong> — verified URLs, zero redundant repetition.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-400">
          <Clock className="h-4 w-4" />
          Est. {hoursSaved} hrs saved by skipping mastered skills
        </div>
      </div>

      {/* Anti-Repetition Banner */}
      {skippedSkills.length > 0 && (
        <div className="glass-card p-4 flex flex-col gap-2 border-cyan-500/20">
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-400">
            <ShieldCheck className="h-4 w-4" />
            Anti-Repetition Filter Active — Courses primarily teaching these mastered skills are excluded:
          </div>
          <div className="flex flex-wrap gap-1.5">
            {skippedSkills.map((sk) => (
              <SkillBadge key={sk} name={sk} variant="matched" className="text-[11px] py-0.5 px-2.5" />
            ))}
          </div>
        </div>
      )}

      {/* Tabs + Filters */}
      <div className="glass-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex gap-1.5 rounded-xl bg-slate-950/50 p-1 border border-white/10 w-fit">
          {[
            { id: "recommended", label: `Recommended (${recommended.length})` },
            { id: "catalog", label: `Full Catalog (${catalog.length})` },
            { id: "bookmarked", label: `Saved (${catalog.filter((c) => c.is_bookmarked).length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                tab === t.id
                  ? "bg-gradient-to-r from-cyan-500 to-purple-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title or skill..."
              className="rounded-xl border border-white/10 bg-slate-950/60 pl-8 pr-3 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none w-44"
            />
          </div>
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="rounded-xl border border-white/10 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
          >
            <option value="All">All Levels</option>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>
          <select
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="rounded-xl border border-white/10 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
          >
            <option value="All">All Pricing</option>
            <option value="Free">Free</option>
            <option value="Free Audit">Free Audit</option>
            <option value="Subscription">Subscription</option>
            <option value="Paid">Paid</option>
          </select>
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="rounded-xl border border-white/10 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
          >
            {providers.map((p) => (
              <option key={p} value={p}>{p === "All" ? "All Providers" : p}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Course Grid */}
      {activeList.length === 0 ? (
        <EmptyState
          icon={tab === "bookmarked" ? Bookmark : BookOpenCheck}
          title={tab === "bookmarked" ? "No bookmarked courses yet" : "No courses match your filters"}
          description="Try clearing a filter or switching to Full Catalog to explore all verified courses."
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {activeList.map((course) => (
            <CourseCard
              key={course.id}
              course={course}
              onToggleBookmark={handleBookmark}
              onUpdateStatus={handleStatus}
            />
          ))}
        </div>
      )}
    </div>
  );
}
