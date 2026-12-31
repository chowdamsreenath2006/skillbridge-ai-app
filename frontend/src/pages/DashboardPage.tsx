import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  Briefcase,
  CheckCircle2,
  Clock,
  FileSearch,
  Layers,
  Loader2,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { StatCard } from "@/components/StatCard";
import { SkillBadge } from "@/components/SkillBadge";
import { CourseCard } from "@/components/CourseCard";
import {
  BeforeAfterChart,
  ExistingVsMissingBar,
  LearningProgressChart,
  SkillCoverageDonut,
  SkillPriorityChart,
} from "@/components/charts/Charts";
import { api } from "@/services/api";
import type { DashboardData } from "@/types";

export function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    try {
      const res = await api.getDashboard();
      setData(res);
    } catch (err: any) {
      toast.error(err.message || "Failed to load dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleBookmark = async (courseId: number) => {
    try {
      const res = await api.toggleBookmark(courseId);
      toast.success(res.is_bookmarked ? "Course bookmarked" : "Bookmark removed");
      loadDashboard();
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
            ? `Completed! Added ${res.skills_added_to_profile.length} new skill(s) to your profile.`
            : "Course marked as completed!"
        );
      } else {
        toast.success("Progress updated.");
      }
      loadDashboard();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
      </div>
    );
  }

  if (!data) return null;
  const { stats, charts } = data;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="glass-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-cyan-500/20">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
            <Sparkles className="h-3.5 w-3.5" />
            AI Engine: {stats.engine_mode.replace("_", " + ")}
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Welcome back, {data.user.full_name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Target Role: <strong className="text-cyan-400">{stats.target_job_role}</strong>
            {" "}•{" "}Resume Completeness: <strong>{stats.resume_completeness}%</strong>
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link to="/copilot" className="ai-button-outline py-2 px-4 text-xs sm:text-sm border-purple-400/35 text-purple-200 hover:border-purple-400">
            <Sparkles className="h-4 w-4 text-purple-400" />
            Ask RAG Copilot
          </Link>
          <Link to="/resume" className="ai-button-outline py-2 px-4 text-xs sm:text-sm">
            <FileSearch className="h-4 w-4 text-cyan-400" />
            Upload Resume
          </Link>
          <Link to="/gap-analysis" className="ai-button py-2 px-4 text-xs sm:text-sm">
            Run Gap Analysis
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Onboarding hint for fresh accounts without resume */}
      {!data.has_resume && stats.total_skills === 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm text-amber-200">
            <strong>Get started in 30 seconds:</strong> Upload your PDF/DOCX resume or add skills manually to unlock real gap analysis and personalized courses.
          </div>
          <Link to="/resume" className="ai-button py-2 px-4 text-xs shrink-0">
            Analyze My Resume
          </Link>
        </div>
      )}

      {/* KPI Grid (8 core metrics) */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <StatCard label="Extracted Skills" value={stats.total_skills} sublabel="In your skill profile" icon={Layers} accent="cyan" />
        <StatCard label="Target Job Role" value={stats.target_job_role.length > 14 ? stats.target_job_role.split(" ").slice(0, 2).join(" ") : stats.target_job_role} sublabel={stats.target_job_role} icon={Briefcase} accent="purple" />
        <StatCard label="Matched Skills" value={stats.matched_skills} sublabel={`${stats.related_skills} related bridgeable`} icon={CheckCircle2} accent="emerald" />
        <StatCard label="Missing Skills" value={stats.missing_skills} sublabel={`${stats.required_coverage}% required coverage`} icon={AlertTriangle} accent="rose" />
        <StatCard label="Job Readiness" value={`${stats.readiness_score}%`} sublabel={`Match rate: ${stats.matching_percentage}%`} icon={Target} accent="blue" />
        <StatCard label="Courses Recommended" value={stats.courses_recommended} sublabel="Zero-repetition picks" icon={BookOpenCheck} accent="purple" />
        <StatCard label="Hours Saved" value={`${stats.hours_saved}h`} sublabel="Avoided repeated content" icon={Clock} accent="emerald" />
        <StatCard label="Learning Progress" value={`${stats.learning_progress}%`} sublabel={`${stats.completed_courses} course(s) completed`} icon={TrendingUp} accent="amber" />
      </div>

      {/* Primary Charts Grid (4 required visual charts) */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="glass-card p-5">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Skill Coverage
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Matched vs related vs missing</p>
            </div>
            <Link to="/gap-analysis" className="text-xs text-cyan-400 hover:underline">Details</Link>
          </div>
          <SkillCoverageDonut data={charts.coverage_donut} centerValue={stats.readiness_score} />
        </div>

        <div className="glass-card p-5">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Existing vs Missing by Category
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Skill distribution across target role domains</p>
            </div>
          </div>
          <ExistingVsMissingBar data={charts.existing_vs_missing} />
        </div>

        <div className="glass-card p-5">
          <div className="mb-2">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Skill Priority Breakdown
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Missing skills ranked by job importance</p>
          </div>
          <SkillPriorityChart data={charts.skill_priority} />
        </div>

        <div className="glass-card p-5">
          <div className="mb-2">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Learning Progress Trajectory
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Actual vs projected readiness across roadmap weeks</p>
          </div>
          <LearningProgressChart data={charts.learning_progress_series} />
        </div>
      </div>

      {/* Before vs After + Top Missing */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="glass-card p-5 lg:col-span-5 space-y-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Before vs After Learning
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Projected gain of <strong className="text-purple-400">+{charts.before_after.improvement_delta}%</strong> readiness upon completing your roadmap
            </p>
          </div>
          <BeforeAfterChart
            before={charts.before_after.before}
            current={charts.before_after.current}
            after={charts.before_after.after_projected}
          />
        </div>

        <div className="glass-card p-5 lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Top Missing Skills to Prioritize
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Highest-impact gaps for {stats.target_job_role}</p>
            </div>
            <Link to="/roadmap" className="text-xs font-semibold text-cyan-400 hover:underline">
              View Roadmap →
            </Link>
          </div>

          {data.top_missing_skills.length === 0 ? (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-5 text-sm text-emerald-300">
              Outstanding! You cover every listed requirement for {stats.target_job_role}.
            </div>
          ) : (
            <div className="space-y-2.5">
              {data.top_missing_skills.map((skill) => (
                <div
                  key={skill.skill_name}
                  className="rounded-xl border border-white/10 bg-slate-950/35 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-slate-900 dark:text-white">
                        {skill.skill_name}
                      </span>
                      <SkillBadge
                        name={skill.priority || "High"}
                        variant={(skill.priority?.toLowerCase() as any) || "high"}
                        className="px-2 py-0.5 text-[10px]"
                      />
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {skill.explanation}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Top Recommended Courses */}
      {data.top_courses.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Recommended Next Courses
            </h2>
            <Link to="/courses" className="text-xs font-semibold text-cyan-400 hover:underline">
              Explore all recommendations →
            </Link>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {data.top_courses.map((course) => (
              <CourseCard
                key={course.id}
                course={course}
                onToggleBookmark={handleBookmark}
                onUpdateStatus={handleStatus}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
