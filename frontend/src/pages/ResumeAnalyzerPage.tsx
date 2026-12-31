import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileSearch,
  FileText,
  GraduationCap,
  Briefcase,
  FolderGit2,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { SkillBadge } from "@/components/SkillBadge";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/services/api";
import type { ResumeProfile, StudentSkill } from "@/types";
import { exportResumeSummary } from "@/utils/export";

export function ResumeAnalyzerPage() {
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [resume, setResume] = useState<ResumeProfile | null>(null);
  const [skills, setSkills] = useState<StudentSkill[]>([]);
  const [pastedText, setPastedText] = useState("");
  const [manualSkill, setManualSkill] = useState("");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    try {
      const [latest, skList] = await Promise.all([api.getLatestResume(), api.getSkills()]);
      setResume(latest);
      setSkills(skList);
      if (latest) setPastedText(latest.raw_text);
    } catch (err: any) {
      toast.error(err.message || "Could not load resume data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleFileUpload = async (file: File) => {
    const valid = /\.(pdf|docx|txt)$/i.test(file.name);
    if (!valid) {
      toast.error("Please upload a PDF, DOCX, or TXT file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("File must be smaller than 5 MB.");
      return;
    }
    setUploading(true);
    try {
      const profile = await api.uploadResume(file);
      setResume(profile);
      setPastedText(profile.raw_text);
      const updatedSkills = await api.getSkills();
      setSkills(updatedSkills);
      toast.success(`Parsed ${file.name} — detected ${profile.extracted_skills.length} skills!`);
    } catch (err: any) {
      toast.error(err.message || "Failed to parse resume.");
    } finally {
      setUploading(false);
    }
  };

  const handleAnalyzeText = async () => {
    if (pastedText.trim().length < 25) {
      toast.error("Please paste more resume content (at least 25 characters).");
      return;
    }
    setAnalyzing(true);
    try {
      const res = await api.analyzeResume({ text: pastedText, save_skills: true });
      setResume(res.resume);
      const updatedSkills = await api.getSkills();
      setSkills(updatedSkills);
      toast.success(`Analyzed! ${res.extracted_skills.length} skills identified (${res.new_skills_saved} new saved).`);
    } catch (err: any) {
      toast.error(err.message || "Analysis failed.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualSkill.trim()) return;
    try {
      const created = await api.addSkill({
        skill_name: manualSkill.trim(),
        proficiency: "Intermediate",
      });
      setSkills((prev) => [...prev, created]);
      setManualSkill("");
      toast.success(`Added "${created.skill_name}" to your skill profile.`);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleRemoveSkill = async (id: number, name: string) => {
    try {
      await api.deleteSkill(id);
      setSkills((prev) => prev.filter((s) => s.id !== id));
      toast.success(`Removed "${name}".`);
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

  // Group extracted skills by category
  const groupedExtracted: Record<string, typeof resume.extracted_skills> = {};
  (resume?.extracted_skills || []).forEach((s) => {
    if (!groupedExtracted[s.category]) groupedExtracted[s.category] = [];
    groupedExtracted[s.category].push(s);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Resume Analyzer
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Upload your PDF or DOCX resume to extract skills, education, projects, experience, and completeness.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {resume && (
            <button
              type="button"
              onClick={() => exportResumeSummary(resume, user?.full_name || "Student")}
              className="ai-button-outline py-2 px-4 text-xs"
            >
              <Download className="h-4 w-4" />
              Export Summary
            </button>
          )}
          <Link to="/gap-analysis" className="ai-button py-2 px-4 text-xs">
            Compare Against Job
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Drag & Drop Upload + Completeness */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files?.[0];
            if (f) handleFileUpload(f);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`lg:col-span-8 glass-card cursor-pointer border-2 border-dashed p-8 flex flex-col items-center justify-center text-center gap-3 transition-all ${
            dragging ? "border-cyan-400 bg-cyan-500/10" : "border-white/15 hover:border-cyan-400/50"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFileUpload(f);
              e.target.value = "";
            }}
          />
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/20 to-purple-500/20 border border-cyan-400/30 text-cyan-400">
            {uploading ? <Loader2 className="h-7 w-7 animate-spin" /> : <UploadCloud className="h-7 w-7" />}
          </div>
          <div>
            <p className="font-display text-base font-bold text-slate-900 dark:text-white">
              {uploading ? "Extracting resume content..." : "Drag & drop your resume here"}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Supports PDF, DOCX, and TXT files (max 5 MB) • Stored privately on server
            </p>
          </div>
          {resume && (
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Active: {resume.filename}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 glass-card p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Resume Completeness
            </p>
            <p className="font-display text-4xl font-extrabold gradient-text">
              {resume ? `${resume.completeness_score}%` : "0%"}
            </p>
          </div>
          <div className="h-3 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-blue-500 to-purple-500 transition-all duration-700"
              style={{ width: `${resume?.completeness_score || 0}%` }}
            />
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
              <span className="text-slate-400">Extracted</span>
              <p className="font-bold text-white mt-0.5">{resume?.extracted_skills.length || 0} skills</p>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
              <span className="text-slate-400">Saved Profile</span>
              <p className="font-bold text-cyan-400 mt-0.5">{skills.length} skills</p>
            </div>
          </div>
        </div>
      </div>

      {/* Paste / Edit Resume Text */}
      <div className="glass-card p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="h-4.5 w-4.5 text-cyan-400" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Extracted / Pasted Resume Text
            </h2>
          </div>
          <button
            type="button"
            onClick={handleAnalyzeText}
            disabled={analyzing}
            className="ai-button py-2 px-4 text-xs self-start"
          >
            {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            Re-Analyze Text
          </button>
        </div>
        <textarea
          rows={7}
          value={pastedText}
          onChange={(e) => setPastedText(e.target.value)}
          placeholder="Or paste your resume text here to run NLP skill extraction immediately..."
          className="w-full rounded-xl border border-white/10 bg-slate-950/50 p-3.5 text-xs sm:text-sm text-slate-200 placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none font-mono leading-relaxed"
        />
      </div>

      {/* Manage Saved Skills Manually */}
      <div className="glass-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Your Saved Skill Profile ({skills.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add missing skills manually or remove incorrect detections.
            </p>
          </div>
          <form onSubmit={handleAddSkill} className="flex gap-2">
            <input
              type="text"
              value={manualSkill}
              onChange={(e) => setManualSkill(e.target.value)}
              placeholder="e.g. Docker, ML, ReactJS..."
              className="rounded-xl border border-white/10 bg-slate-950/60 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
            <button type="submit" className="ai-button py-1.5 px-3 text-xs">
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>
        </div>

        <div className="flex flex-wrap gap-2">
          {skills.length === 0 ? (
            <p className="text-xs text-slate-400">No skills saved yet. Upload a resume or add one above.</p>
          ) : (
            skills.map((s) => (
              <SkillBadge
                key={s.id}
                name={s.skill_name}
                meta={`${Math.round(s.confidence * 100)}%`}
                variant={s.skill_type === "soft" ? "medium" : "matched"}
                onRemove={() => handleRemoveSkill(s.id, s.skill_name)}
              />
            ))
          )}
        </div>
      </div>

      {/* Extracted Confidence Breakdown & Sections */}
      {resume && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7 glass-card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <FileSearch className="h-4.5 w-4.5 text-purple-400" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Skill Categories & Confidence Scores
              </h2>
            </div>
            <div className="space-y-4">
              {Object.entries(groupedExtracted).map(([cat, list]) => (
                <div key={cat} className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {cat} ({list.length})
                  </h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {list.map((sk) => (
                      <div
                        key={sk.skill_name}
                        className="rounded-xl border border-white/10 bg-slate-950/35 px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">{sk.skill_name}</p>
                          <p className="text-[10px] text-slate-400">
                            {sk.mentions} mention(s) • {sk.matched_terms.join(", ")}
                          </p>
                        </div>
                        <span className="text-xs font-bold text-cyan-400 shrink-0">
                          {Math.round(sk.confidence * 100)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="glass-card p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-cyan-400">
                <GraduationCap className="h-4.5 w-4.5" />
                <h3 className="font-display text-sm font-bold text-white">Education</h3>
              </div>
              {resume.education.length ? (
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {resume.education.map((e, i) => <li key={i} className="rounded-lg bg-white/5 px-3 py-2">{e}</li>)}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">No education section detected.</p>
              )}
            </div>

            <div className="glass-card p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-purple-400">
                <FolderGit2 className="h-4.5 w-4.5" />
                <h3 className="font-display text-sm font-bold text-white">Projects</h3>
              </div>
              {resume.projects.length ? (
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {resume.projects.slice(0, 6).map((p, i) => <li key={i} className="rounded-lg bg-white/5 px-3 py-2">{p}</li>)}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">No projects section detected.</p>
              )}
            </div>

            <div className="glass-card p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-emerald-400">
                <Briefcase className="h-4.5 w-4.5" />
                <h3 className="font-display text-sm font-bold text-white">Experience</h3>
              </div>
              {resume.experience.length ? (
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {resume.experience.slice(0, 6).map((x, i) => <li key={i} className="rounded-lg bg-white/5 px-3 py-2">{x}</li>)}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">No experience section detected.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
