import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  Loader2,
  Map,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { SkillBadge } from "@/components/SkillBadge";
import { EmptyState } from "@/components/EmptyState";
import { api } from "@/services/api";
import type { LearningRoadmap } from "@/types";

export function RoadmapPage() {
  const [roadmap, setRoadmap] = useState<LearningRoadmap | null>(null);
  const [hoursPerWeek, setHoursPerWeek] = useState(10);
  const [targetWeeks, setTargetWeeks] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const loadRoadmap = async () => {
    try {
      const data = await api.getActiveRoadmap();
      setRoadmap(data);
      if (data?.hours_per_week) setHoursPerWeek(data.hours_per_week);
    } catch (err: any) {
      toast.error(err.message || "Failed to load roadmap.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRoadmap();
  }, []);

  const handleRegenerate = async () => {
    setGenerating(true);
    try {
      const plan = await api.generateRoadmap({
        hours_per_week: hoursPerWeek,
        target_weeks: targetWeeks ? Number(targetWeeks) : undefined,
      });
      setRoadmap(plan);
      toast.success("Personalized learning roadmap regenerated!");
    } catch (err: any) {
      toast.error(err.message || "Could not regenerate roadmap.");
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleCourse = async (courseId: number, currentCompleted: boolean) => {
    try {
      const res = await api.updateProgress({
        course_id: courseId,
        status: currentCompleted ? "not_started" : "completed",
      });
      if (!currentCompleted) {
        toast.success(
          res.skills_added_to_profile.length
            ? `Marked complete! Added ${res.skills_added_to_profile.join(", ")} to profile.`
            : "Course marked complete!"
        );
      } else {
        toast.success("Course status reset.");
      }
      await loadRoadmap();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  if (loading) {
    return (
      <div className="flex h-80 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Personalized Learning Roadmap
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Sequenced week-by-week plan built from your actual missing skills and prerequisites.
          </p>
        </div>

        {/* Adjustable pacing controls */}
        <div className="glass-card p-3 flex flex-wrap items-center gap-3">
          <label className="text-xs text-slate-400 flex items-center gap-1.5">
            Hours/week:
            <input
              type="number"
              min={2}
              max={45}
              value={hoursPerWeek}
              onChange={(e) => setHoursPerWeek(Number(e.target.value) || 10)}
              className="w-16 rounded-lg border border-white/15 bg-slate-950 px-2 py-1 text-xs text-white text-center"
            />
          </label>
          <label className="text-xs text-slate-400 flex items-center gap-1.5">
            Min Weeks:
            <input
              type="number"
              min={1}
              max={24}
              placeholder="Auto"
              value={targetWeeks}
              onChange={(e) => setTargetWeeks(e.target.value)}
              className="w-16 rounded-lg border border-white/15 bg-slate-950 px-2 py-1 text-xs text-white text-center"
            />
          </label>
          <button
            type="button"
            onClick={handleRegenerate}
            disabled={generating}
            className="ai-button py-1.5 px-3.5 text-xs"
          >
            {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Regenerate
          </button>
        </div>
      </div>

      {!roadmap ? (
        <EmptyState
          icon={Map}
          title="No roadmap generated yet"
          description="Select a target role and click Regenerate to build your personalized week-by-week learning roadmap."
          action={
            <button onClick={handleRegenerate} className="ai-button">
              <Sparkles className="h-4 w-4" /> Generate Roadmap
            </button>
          }
        />
      ) : (
        <>
          {/* Progress Overview Banner */}
          <div className="glass-card p-6 space-y-4 border-purple-500/25">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-purple-400">
                  {roadmap.target_role}
                </p>
                <h2 className="font-display text-xl font-bold text-white">{roadmap.title}</h2>
              </div>
              <div className="flex flex-wrap gap-4 text-xs">
                <div className="flex items-center gap-1.5 text-slate-300">
                  <Clock className="h-4 w-4 text-cyan-400" />
                  <span><strong>{roadmap.total_hours}</strong> total hrs ({roadmap.total_weeks} wks)</span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-300">
                  <Target className="h-4 w-4 text-amber-400" />
                  <span>Before: <strong>{roadmap.baseline_readiness}%</strong></span>
                </div>
                <div className="flex items-center gap-1.5 text-emerald-400">
                  <TrendingUp className="h-4 w-4" />
                  <span>After: <strong>{roadmap.projected_readiness}%</strong></span>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">
                  Completion Progress ({roadmap.completed_courses} / {roadmap.total_courses} courses)
                </span>
                <span className="font-bold text-cyan-400">{roadmap.completion_percentage}%</span>
              </div>
              <div className="h-3 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-blue-500 to-purple-500 transition-all duration-500"
                  style={{ width: `${roadmap.completion_percentage}%` }}
                />
              </div>
            </div>
          </div>

          {/* Weekly Timeline */}
          <div className="relative space-y-5 pl-6 sm:pl-8 before:absolute before:left-2.5 sm:before:left-3.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-gradient-to-b before:from-cyan-400/60 before:via-purple-500/50 before:to-transparent">
            {roadmap.weeks.map((week) => (
              <div key={week.week} className="relative">
                <span
                  className={`absolute -left-6 sm:-left-8 top-5 flex h-5 w-5 sm:h-7 sm:w-7 items-center justify-center rounded-full border text-[10px] sm:text-xs font-bold ${
                    week.completed
                      ? "border-emerald-400 bg-emerald-500/20 text-emerald-300"
                      : "border-cyan-400 bg-[#070b18] text-cyan-300"
                  }`}
                >
                  {week.completed ? <CheckCircle2 className="h-3.5 w-3.5" /> : week.week}
                </span>

                <div className="glass-card p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                        Week {week.week} • ~{week.estimated_hours} hrs
                      </span>
                      <h3 className="font-display text-lg font-bold text-white mt-0.5">{week.title}</h3>
                      <p className="text-xs text-slate-400 mt-1">{week.milestone}</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {week.focus_skills.map((sk) => (
                        <SkillBadge key={sk} name={sk} variant="related" className="text-[11px] px-2.5 py-0.5" />
                      ))}
                    </div>
                  </div>

                  {/* Mapped Courses */}
                  {week.courses.length > 0 && (
                    <div className="space-y-2">
                      {week.courses.map((c) => (
                        <div
                          key={c.course_id}
                          className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                            c.completed
                              ? "border-emerald-500/35 bg-emerald-500/10"
                              : "border-white/10 bg-slate-950/40 hover:border-cyan-400/30"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <button
                              type="button"
                              onClick={() => handleToggleCourse(c.course_id, c.completed)}
                              className="mt-0.5 text-slate-400 hover:text-emerald-400 transition-colors"
                              title={c.completed ? "Mark incomplete" : "Mark completed"}
                            >
                              {c.completed ? (
                                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                              ) : (
                                <Circle className="h-5 w-5" />
                              )}
                            </button>
                            <div>
                              <p className={`text-sm font-semibold ${c.completed ? "line-through text-slate-400" : "text-white"}`}>
                                {c.title}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {c.provider} • {c.duration_hours} hrs • {c.level} • {c.price_category}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 self-end sm:self-center">
                            <a
                              href={c.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20"
                            >
                              Start <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Weekly Goals */}
                  <div className="pt-2 border-t border-white/10">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                      Weekly Goals
                    </p>
                    <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
                      {week.goals.map((g, i) => (
                        <li key={i}>{g}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
