import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Briefcase,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { SkillBadge } from "@/components/SkillBadge";
import { api } from "@/services/api";
import type { JobDescription } from "@/types";

export function JobAnalyzerPage() {
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [jobs, setJobs] = useState<JobDescription[]>([]);
  const [selectedJob, setSelectedJob] = useState<JobDescription | null>(null);
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [descriptionText, setDescriptionText] = useState("");
  const [newSkill, setNewSkill] = useState("");
  const [newSkillType, setNewSkillType] = useState<"required" | "optional" | "soft">("required");
  const [newSkillImp, setNewSkillImp] = useState<"Critical" | "High" | "Medium" | "Low">("High");
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);

  const loadJobs = async (selectId?: number) => {
    try {
      const list = await api.getJobs();
      setJobs(list);
      if (selectId) {
        const found = list.find((j) => j.id === selectId);
        if (found) setSelectedJob(found);
      } else if (!selectedJob && list.length > 0) {
        const ds = list.find((j) => j.title === "Data Scientist") || list[0];
        setSelectedJob(ds);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to load job roles.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadJobs();
  }, []);

  const handleAnalyzeCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || descriptionText.trim().length < 20) {
      toast.error("Enter a job title and paste at least 20 characters of job description.");
      return;
    }
    setAnalyzing(true);
    try {
      const created = await api.analyzeJob({
        title: title.trim(),
        company: company.trim(),
        description_text: descriptionText.trim(),
      });
      toast.success(`Analyzed "${created.title}" — ${created.required_skills.length} skills extracted!`);
      setTitle("");
      setCompany("");
      setDescriptionText("");
      await loadJobs(created.id);
      setSelectedJob(created);
    } catch (err: any) {
      toast.error(err.message || "Job analysis failed.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleUploadJD = async (file: File) => {
    try {
      const res = await api.uploadJobFile(file);
      setDescriptionText(res.text);
      if (!title) setTitle(file.name.replace(/\.(pdf|docx|txt)$/i, "").replace(/[_-]+/g, " "));
      toast.success(`Loaded text from ${res.filename}. Click "Analyze Job Requirements".`);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleAddJobSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJob || selectedJob.is_preset || !newSkill.trim()) return;
    try {
      const updated = await api.addJobSkill(selectedJob.id, {
        skill_name: newSkill.trim(),
        requirement_type: newSkillType,
        importance: newSkillImp,
      });
      setSelectedJob(updated);
      setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
      setNewSkill("");
      toast.success("Required skill added.");
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleRemoveJobSkill = async (reqId: number) => {
    if (!selectedJob || selectedJob.is_preset) return;
    try {
      const updated = await api.removeJobSkill(selectedJob.id, reqId);
      setSelectedJob(updated);
      setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
      toast.success("Removed skill from job requirements.");
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleDeleteJob = async (jobId: number) => {
    try {
      await api.deleteJob(jobId);
      toast.success("Custom job deleted.");
      const remaining = jobs.filter((j) => j.id !== jobId);
      setJobs(remaining);
      setSelectedJob(remaining[0] || null);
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

  const presetJobs = jobs.filter((j) => j.is_preset);
  const customJobs = jobs.filter((j) => !j.is_preset);

  const reqSkills = (selectedJob?.required_skills || []).filter((s) => s.requirement_type === "required");
  const optSkills = (selectedJob?.required_skills || []).filter((s) => s.requirement_type === "optional");
  const softSkills = (selectedJob?.required_skills || []).filter((s) => s.requirement_type === "soft");

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Job Description Analyzer
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Select a preset target career role or analyze any custom job posting via text, PDF, or DOCX.
          </p>
        </div>
        {selectedJob && (
          <button
            type="button"
            onClick={() => navigate(`/gap-analysis?jobId=${selectedJob.id}`)}
            className="ai-button py-2 px-4 text-xs self-start"
          >
            Run Gap Analysis
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Preset Roles Selector */}
      <div className="glass-card p-5 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
          10 Preset Target Career Roles
        </p>
        <div className="flex flex-wrap gap-2">
          {presetJobs.map((role) => (
            <button
              key={role.id}
              type="button"
              onClick={() => setSelectedJob(role)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all ${
                selectedJob?.id === role.id
                  ? "border-cyan-400 bg-cyan-500/20 text-cyan-300 shadow-glow"
                  : "border-white/10 bg-slate-950/40 text-slate-300 hover:border-cyan-400/40"
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              {role.title}
            </button>
          ))}
        </div>

        {customJobs.length > 0 && (
          <div className="pt-2 border-t border-white/10 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-purple-400">
              Your Analyzed Custom Jobs
            </p>
            <div className="flex flex-wrap gap-2">
              {customJobs.map((cj) => (
                <button
                  key={cj.id}
                  type="button"
                  onClick={() => setSelectedJob(cj)}
                  className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all ${
                    selectedJob?.id === cj.id
                      ? "border-purple-400 bg-purple-500/20 text-purple-200"
                      : "border-white/10 bg-slate-950/40 text-slate-300 hover:border-purple-400/40"
                  }`}
                >
                  {cj.title}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Main Split: Custom JD Form + Selected Job Inspector */}
      <div className="grid gap-5 lg:grid-cols-12">
        <form onSubmit={handleAnalyzeCustom} className="lg:col-span-5 glass-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">Analyze Custom Job</h2>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-cyan-400 hover:border-cyan-400/40"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload PDF/DOCX
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.docx,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUploadJD(f);
                e.target.value = "";
              }}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Job Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Junior Machine Learning Engineer"
              className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Company (Optional)</label>
            <input
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="e.g. Acme AI Labs"
              className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Job Description</label>
            <textarea
              rows={8}
              required
              value={descriptionText}
              onChange={(e) => setDescriptionText(e.target.value)}
              placeholder="Paste the full job posting here including required skills, nice-to-haves, tools, and qualifications..."
              className="w-full rounded-xl border border-white/10 bg-slate-950/60 p-3 text-xs sm:text-sm text-slate-200 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <button type="submit" disabled={analyzing} className="ai-button w-full py-2.5 text-sm">
            {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Analyze Job Requirements
          </button>
        </form>

        {/* Selected Job Breakdown */}
        {selectedJob && (
          <div className="lg:col-span-7 glass-card p-5 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-purple-400">
                  {selectedJob.is_preset ? "Preset Role Benchmark" : `Custom Job • ${selectedJob.company || "Saved"}`}
                </span>
                <h2 className="font-display text-xl font-bold text-white mt-0.5">{selectedJob.title}</h2>
                <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">{selectedJob.description_text}</p>
              </div>
              {!selectedJob.is_preset && (
                <button
                  type="button"
                  onClick={() => handleDeleteJob(selectedJob.id)}
                  className="rounded-lg border border-rose-500/30 p-2 text-rose-400 hover:bg-rose-500/15"
                  title="Delete custom job"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                  Required Technical Skills ({reqSkills.length})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {reqSkills.map((s) => (
                    <SkillBadge
                      key={s.id}
                      name={s.skill_name}
                      meta={s.importance}
                      variant={s.importance === "Critical" ? "critical" : "matched"}
                      onRemove={!selectedJob.is_preset ? () => handleRemoveJobSkill(s.id) : undefined}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-purple-400">
                  Optional / Nice-to-Have Skills ({optSkills.length})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {optSkills.length ? optSkills.map((s) => (
                    <SkillBadge
                      key={s.id}
                      name={s.skill_name}
                      variant="related"
                      onRemove={!selectedJob.is_preset ? () => handleRemoveJobSkill(s.id) : undefined}
                    />
                  )) : <span className="text-xs text-slate-500">None detected</span>}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                  Soft Skills ({softSkills.length})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {softSkills.length ? softSkills.map((s) => (
                    <SkillBadge
                      key={s.id}
                      name={s.skill_name}
                      variant="medium"
                      onRemove={!selectedJob.is_preset ? () => handleRemoveJobSkill(s.id) : undefined}
                    />
                  )) : <span className="text-xs text-slate-500">None detected</span>}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 pt-2">
                <div className="rounded-xl bg-slate-950/45 border border-white/10 p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-slate-400 mb-1">Experience</p>
                  <p className="text-xs text-slate-300">
                    {selectedJob.experience_requirements?.[0] || "Not explicitly specified"}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-950/45 border border-white/10 p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-slate-400 mb-1">Education</p>
                  <p className="text-xs text-slate-300">
                    {selectedJob.education_requirements?.[0] || "Not explicitly specified"}
                  </p>
                </div>
              </div>

              {/* Editable Skills for custom jobs */}
              {!selectedJob.is_preset && (
                <form onSubmit={handleAddJobSkill} className="pt-3 border-t border-white/10 flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                    placeholder="Add missing requirement..."
                    className="flex-1 min-w-[140px] rounded-xl border border-white/10 bg-slate-950/60 px-3 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  />
                  <select
                    value={newSkillType}
                    onChange={(e) => setNewSkillType(e.target.value as any)}
                    className="rounded-xl border border-white/10 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="required">Required</option>
                    <option value="optional">Optional</option>
                    <option value="soft">Soft Skill</option>
                  </select>
                  <select
                    value={newSkillImp}
                    onChange={(e) => setNewSkillImp(e.target.value as any)}
                    className="rounded-xl border border-white/10 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                  <button type="submit" className="ai-button py-1.5 px-3 text-xs">
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
