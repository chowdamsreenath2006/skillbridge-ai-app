import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  GitCompare,
  Loader2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { SkillBadge } from "@/components/SkillBadge";
import { ExistingVsMissingBar, SkillCoverageDonut } from "@/components/charts/Charts";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/services/api";
import type { JobDescription, SkillGapResult } from "@/types";
import { exportSkillGapReport } from "@/utils/export";

export function SkillGapPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [jobs, setJobs] = useState<JobDescription[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<number | undefined>(
    searchParams.get("jobId") ? Number(searchParams.get("jobId")) : undefined
  );
  const [result, setResult] = useState<SkillGapResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  const runComparison = async (jobId?: number) => {
    setRunning(true);
    try {
      const res = await api.compareSkills({ job_id: jobId });
      setResult(res);
      if (res.job_id) setSelectedJobId(res.job_id);
    } catch (err: any) {
      toast.error(err.message || "Comparison failed.");
    } finally {
      setRunning(false);
      setLoading(false);
    }
  };

  useEffect(() => {
    api.getJobs().then((list) => {
      setJobs(list);
      const initialId = searchParams.get("jobId")
        ? Number(searchParams.get("jobId"))
        : undefined;
      runComparison(initialId);
    });
  }, []);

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
            Intelligent Skill Gap Analysis
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Semantic matching compares your profile against job requirements using synonym normalization & ontology graphs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedJobId || ""}
            onChange={(e) => {
              const id = Number(e.target.value);
              setSelectedJobId(id);
              runComparison(id);
            }}
            className="rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
          >
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.is_preset ? `Preset: ${j.title}` : `Custom: ${j.title}`}
              </option>
            ))}
          </select>
          {result && (
            <button
              type="button"
              onClick={() => exportSkillGapReport(result, user?.full_name || "Student")}
              className="ai-button-outline py-2 px-3.5 text-xs"
            >
              <Download className="h-4 w-4" />
              Export Report
            </button>
          )}
          <Link to="/courses" className="ai-button py-2 px-4 text-xs">
            View Gap Courses
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {running && (
        <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2 text-xs text-cyan-300 flex items-center gap-2">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Running semantic similarity comparison...
        </div>
      )}

      {result && (
        <>
          {/* Summary Strip */}
          <div className="grid gap-4 grid-cols-2 lg:grid-cols-5">
            <div className="glass-card p-4">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Readiness Score</p>
              <p className="mt-1 font-display text-3xl font-extrabold gradient-text">{result.readiness_score}%</p>
            </div>
            <div className="glass-card p-4">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Match Rate</p>
              <p className="mt-1 font-display text-3xl font-bold text-cyan-400">{result.matching_percentage}%</p>
            </div>
            <div className="glass-card p-4">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Required Coverage</p>
              <p className="mt-1 font-display text-3xl font-bold text-emerald-400">{result.required_coverage}%</p>
            </div>
            <div className="glass-card p-4">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Missing Skills</p>
              <p className="mt-1 font-display text-3xl font-bold text-rose-400">{result.missing_count}</p>
            </div>
            <div className="glass-card p-4 col-span-2 lg:col-span-1">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Hours Saved</p>
              <p className="mt-1 font-display text-3xl font-bold text-purple-400">{result.hours_saved}h</p>
            </div>
          </div>

          {/* Visual Comparison Charts */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="glass-card p-5">
              <h2 className="font-display text-base font-bold text-white mb-1">
                Overall Match Distribution
              </h2>
              <p className="text-xs text-slate-400 mb-2">
                Engine: {result.engine_mode.replace("_", " + ")} • Target: {result.job_title}
              </p>
              <SkillCoverageDonut
                data={[
                  { name: "Matched", value: result.matched_count, color: "#22d3ee" },
                  { name: "Related", value: result.related_count, color: "#a855f7" },
                  { name: "Missing", value: result.missing_count, color: "#f43f5e" },
                ]}
                centerValue={result.readiness_score}
              />
            </div>

            <div className="glass-card p-5">
              <h2 className="font-display text-base font-bold text-white mb-1">
                Category Gap Breakdown
              </h2>
              <p className="text-xs text-slate-400 mb-2">
                Compare matched vs related vs missing across domains
              </p>
              <ExistingVsMissingBar data={result.category_breakdown} />
            </div>
          </div>

          {/* A. Matched Skills */}
          <div className="glass-card p-5 space-y-3 border-cyan-500/20">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-cyan-400" />
              <h2 className="font-display text-lg font-bold text-white">
                Matched Skills ({result.matched_count})
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              Skills already proven in your profile. Courses focused on these skills will be automatically deprioritized to save study time.
            </p>
            <div className="flex flex-wrap gap-2">
              {result.matched_skills.length ? (
                result.matched_skills.map((s) => (
                  <SkillBadge
                    key={s.skill_name}
                    name={s.skill_name}
                    meta={s.proficiency || `${Math.round(s.similarity * 100)}%`}
                    variant="matched"
                  />
                ))
              ) : (
                <p className="text-xs text-slate-500">No direct matches yet. Upload your resume or add skills.</p>
              )}
            </div>
          </div>

          {/* B. Related Skills */}
          <div className="glass-card p-5 space-y-3 border-purple-500/20">
            <div className="flex items-center gap-2">
              <GitCompare className="h-5 w-5 text-purple-400" />
              <h2 className="font-display text-lg font-bold text-white">
                Related Skills — Bridgeable ({result.related_count})
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              Curated ontology matches where an existing skill gives you a head start but targeted practice is still valuable.
            </p>
            {result.related_skills.length === 0 ? (
              <p className="text-xs text-slate-500">No partial semantic overlaps detected for this role.</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {result.related_skills.map((s) => (
                  <div key={s.skill_name} className="rounded-xl border border-purple-500/25 bg-purple-500/10 p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap text-xs font-semibold text-purple-200">
                        <span className="rounded-full bg-purple-500/25 px-2.5 py-0.5">{s.related_to}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-purple-400" />
                        <span className="rounded-full bg-cyan-500/20 text-cyan-200 px-2.5 py-0.5">{s.skill_name}</span>
                      </div>
                      <span className="text-[11px] font-bold text-purple-300">
                        {Math.round(s.similarity * 100)}%
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">{s.explanation}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* C. Missing Skills (Prioritized with Explanations) */}
          <div className="glass-card p-5 space-y-4 border-rose-500/20">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-rose-400" />
                <h2 className="font-display text-lg font-bold text-white">
                  Missing Skills — Prioritized ({result.missing_count})
                </h2>
              </div>
              <Link to="/roadmap" className="text-xs font-semibold text-cyan-400 hover:underline flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5" /> Generate Learning Roadmap
              </Link>
            </div>
            {result.missing_skills.length === 0 ? (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-4 text-sm text-emerald-300">
                Amazing! Zero missing skills remain for {result.job_title}.
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {result.missing_skills.map((s) => (
                  <div
                    key={s.skill_name}
                    className="rounded-xl border border-white/10 bg-slate-950/40 p-4 space-y-2 hover:border-rose-400/35 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-sm text-white">{s.skill_name}</h3>
                        <p className="text-[11px] text-slate-400">
                          {s.category} • {s.requirement_type}
                        </p>
                      </div>
                      <SkillBadge
                        name={s.priority || "High"}
                        variant={(s.priority?.toLowerCase() as any) || "high"}
                      />
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{s.explanation}</p>
                    <div className="pt-1">
                      <Link
                        to={`/copilot?q=${encodeURIComponent(`Why is ${s.skill_name} important for ${result.job_title}, and how should I learn it?`)}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-purple-400/30 bg-purple-500/10 px-2.5 py-1 text-[11px] font-semibold text-purple-300 hover:bg-purple-500/20 transition-colors"
                      >
                        <Sparkles className="h-3 w-3" /> Ask RAG Copilot
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
