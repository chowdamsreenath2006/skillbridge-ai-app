import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Award,
  Clock,
  Loader2,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { StatCard } from "@/components/StatCard";
import { BeforeAfterChart, SkillCoverageDonut, SkillPriorityChart } from "@/components/charts/Charts";
import { api } from "@/services/api";

const tooltipStyle = {
  backgroundColor: "rgba(10, 15, 32, 0.94)",
  border: "1px solid rgba(148, 163, 184, 0.25)",
  borderRadius: "12px",
  color: "#f8fafc",
  fontSize: "12px",
};

export function AnalyticsPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getAnalytics()
      .then(setData)
      .catch((err) => toast.error(err.message || "Failed to load analytics."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex h-80 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
      </div>
    );
  }
  if (!data) return null;

  const { summary, charts } = data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          Job Readiness Analytics
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Real metrics computed dynamically from your skills, comparisons, courses, and learning roadmap.
        </p>
      </div>

      {/* Summary KPIs */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <StatCard label="Job Readiness" value={`${summary.readiness_score}%`} sublabel={`Match rate: ${summary.matching_percentage}%`} icon={Target} accent="cyan" />
        <StatCard label="Critical Missing" value={summary.critical_missing_count} sublabel={`${summary.required_coverage}% required covered`} icon={AlertTriangle} accent="rose" />
        <StatCard label="Est. Prep Remaining" value={`${summary.estimated_weeks_left} wks`} sublabel={`${summary.remaining_hours} hrs left of ${summary.total_hours_estimated}h`} icon={Clock} accent="purple" />
        <StatCard label="Mastered Skills" value={summary.mastered_skills} sublabel={`Out of ${summary.total_skills} total skills`} icon={Award} accent="emerald" />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="glass-card p-5">
          <h2 className="font-display text-base font-bold text-white mb-1">Before vs After Learning</h2>
          <p className="text-xs text-slate-400 mb-3">
            Projected jump: +{charts.before_after.improvement_delta}% job readiness
          </p>
          <BeforeAfterChart
            before={charts.before_after.before}
            current={charts.before_after.current}
            after={charts.before_after.after_projected}
          />
        </div>

        <div className="glass-card p-5">
          <h2 className="font-display text-base font-bold text-white mb-1">Skill Coverage Snapshot</h2>
          <p className="text-xs text-slate-400 mb-3">Matched vs related vs missing</p>
          <SkillCoverageDonut data={charts.coverage_donut} centerValue={summary.readiness_score} />
        </div>

        <div className="glass-card p-5">
          <h2 className="font-display text-base font-bold text-white mb-1">Proficiency Distribution</h2>
          <p className="text-xs text-slate-400 mb-3">Skill mastery depth across your profile</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.proficiency_distribution} margin={{ top: 10, right: 12, left: -18, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="level" tick={{ fontSize: 12, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Skills" radius={[8, 8, 0, 0]} barSize={46}>
                  <Cell fill="#38bdf8" />
                  <Cell fill="#818cf8" />
                  <Cell fill="#a855f7" />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card p-5">
          <h2 className="font-display text-base font-bold text-white mb-1">Missing Skill Priority</h2>
          <p className="text-xs text-slate-400 mb-3">Focus study time on Critical & High first</p>
          <SkillPriorityChart data={charts.skill_priority} />
        </div>

        <div className="glass-card p-5">
          <h2 className="font-display text-base font-bold text-white mb-1">Skills Acquired Over Time</h2>
          <p className="text-xs text-slate-400 mb-3">Cumulative growth from resume, manual additions & courses</p>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.skills_over_time} margin={{ top: 10, right: 14, left: -18, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Line type="monotone" dataKey="total_skills" name="Total Skills" stroke="#22d3ee" strokeWidth={3} dot={{ fill: "#22d3ee", r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card p-5">
          <h2 className="font-display text-base font-bold text-white mb-1">Course Completion Analytics</h2>
          <p className="text-xs text-slate-400 mb-3">{summary.hours_saved} hours saved via anti-repetition filtering</p>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.course_completion} margin={{ top: 10, right: 12, left: -18, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="status" tick={{ fontSize: 12, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Courses" radius={[8, 8, 0, 0]} barSize={46}>
                  {charts.course_completion.map((entry: any) => (
                    <Cell key={entry.status} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Historical Comparisons */}
      {charts.readiness_history && charts.readiness_history.length > 0 && (
        <div className="glass-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4.5 w-4.5 text-cyan-400" />
            <h2 className="font-display text-base font-bold text-white">Recent Skill Gap Snapshots</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-white/10">
                <tr>
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Target Role</th>
                  <th className="py-2 pr-4">Readiness</th>
                  <th className="py-2 pr-4">Required Coverage</th>
                  <th className="py-2">Missing Skills</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-slate-200">
                {charts.readiness_history.map((h: any, i: number) => (
                  <tr key={i}>
                    <td className="py-2.5 pr-4 text-slate-400">{h.date}</td>
                    <td className="py-2.5 pr-4 font-medium">{h.role}</td>
                    <td className="py-2.5 pr-4 text-cyan-400 font-semibold">{h.readiness}%</td>
                    <td className="py-2.5 pr-4">{h.coverage}%</td>
                    <td className="py-2.5 text-rose-400">{h.missing}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
