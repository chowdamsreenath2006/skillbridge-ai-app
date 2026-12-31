import { useEffect, useState } from "react";
import {
  Award,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Save,
  Trash2,
  UserCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/services/api";
import type { StudentSkill } from "@/types";

const CATEGORIES = [
  "Programming Languages",
  "AI & Machine Learning",
  "Data Science & Analytics",
  "Web Frameworks",
  "Databases",
  "Cloud & DevOps",
  "Cybersecurity",
  "Tools & Platforms",
  "Soft Skills",
];

export function SkillProfilePage() {
  const { user, refreshUser } = useAuth();
  const [skills, setSkills] = useState<StudentSkill[]>([]);
  const [loading, setLoading] = useState(true);
  const [skillName, setSkillName] = useState("");
  const [category, setCategory] = useState("Programming Languages");
  const [proficiency, setProficiency] = useState<"Beginner" | "Intermediate" | "Advanced">("Intermediate");
  const [evidence, setEvidence] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editProf, setEditProf] = useState<"Beginner" | "Intermediate" | "Advanced">("Intermediate");
  const [editEvidence, setEditEvidence] = useState("");

  // Student Profile fields
  const [headline, setHeadline] = useState(user?.headline || "");
  const [education, setEducation] = useState(user?.education_summary || "");
  const [savingProfile, setSavingProfile] = useState(false);

  const loadSkills = async () => {
    try {
      const list = await api.getSkills();
      setSkills(list);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSkills();
    setHeadline(user?.headline || "");
    setEducation(user?.education_summary || "");
  }, [user]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillName.trim()) return;
    try {
      await api.addSkill({
        skill_name: skillName.trim(),
        category,
        proficiency,
        evidence: evidence.trim(),
        is_mastered: proficiency === "Advanced",
      });
      toast.success(`Added "${skillName.trim()}"!`);
      setSkillName("");
      setEvidence("");
      loadSkills();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleUpdate = async (id: number) => {
    try {
      await api.updateSkill(id, {
        proficiency: editProf,
        evidence: editEvidence,
      });
      setEditingId(null);
      toast.success("Skill updated.");
      loadSkills();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleToggleMastered = async (sk: StudentSkill) => {
    try {
      await api.updateSkill(sk.id, { is_mastered: !sk.is_mastered });
      toast.success(!sk.is_mastered ? `${sk.skill_name} marked mastered!` : `Mastery cleared for ${sk.skill_name}`);
      loadSkills();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleDelete = async (id: number, name: string) => {
    try {
      await api.deleteSkill(id);
      toast.success(`Removed "${name}".`);
      setSkills((prev) => prev.filter((s) => s.id !== id));
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.updateProfile({ headline, education_summary: education });
      await refreshUser();
      toast.success("Profile updated!");
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-80 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
      </div>
    );
  }

  const grouped: Record<string, StudentSkill[]> = {};
  skills.forEach((s) => {
    if (!grouped[s.category]) grouped[s.category] = [];
    grouped[s.category].push(s);
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          Skill Profile Management
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Curate your skills, proficiency levels, learning evidence, and mastered certifications.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Add Skill Form */}
        <form onSubmit={handleAdd} className="lg:col-span-7 glass-card p-5 space-y-4">
          <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Plus className="h-4.5 w-4.5 text-cyan-400" /> Add New Skill
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={skillName}
              onChange={(e) => setSkillName(e.target.value)}
              placeholder="Skill name (e.g. Docker, ML)"
              className="rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select
              value={proficiency}
              onChange={(e) => setProficiency(e.target.value as any)}
              className="rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
            <input
              type="text"
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              placeholder="Evidence (project URL / course)"
              className="rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <button type="submit" className="ai-button py-2 px-5 text-xs">
            <Plus className="h-4 w-4" /> Save to Profile
          </button>
        </form>

        {/* Student Bio Card */}
        <form onSubmit={handleSaveProfile} className="lg:col-span-5 glass-card p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
            <UserCircle2 className="h-4.5 w-4.5 text-purple-400" /> Student Profile
          </h2>
          <input
            type="text"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="Headline"
            className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
          />
          <input
            type="text"
            value={education}
            onChange={(e) => setEducation(e.target.value)}
            placeholder="Education (e.g. B.Tech CS, 2026)"
            className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
          />
          <button type="submit" disabled={savingProfile} className="ai-button-outline py-2 px-4 text-xs">
            <Save className="h-3.5 w-3.5" /> {savingProfile ? "Saving..." : "Update Bio"}
          </button>
        </form>
      </div>

      {/* Categorized Skills Grid */}
      <div className="space-y-5">
        {Object.entries(grouped).map(([cat, list]) => (
          <div key={cat} className="glass-card p-5 space-y-3">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-cyan-400">
              {cat} ({list.length})
            </h3>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {list.map((sk) => (
                <div
                  key={sk.id}
                  className={`rounded-xl border p-3.5 space-y-2 transition-all ${
                    sk.is_mastered
                      ? "border-emerald-500/35 bg-emerald-500/8"
                      : "border-white/10 bg-slate-950/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm text-white flex items-center gap-1.5">
                        {sk.skill_name}
                        {sk.is_mastered && <Award className="h-3.5 w-3.5 text-emerald-400" />}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {sk.proficiency} • source: {sk.source.replace("_", " ")}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleToggleMastered(sk)}
                        className={`rounded-lg p-1.5 transition-colors ${
                          sk.is_mastered ? "text-emerald-400 bg-emerald-500/15" : "text-slate-400 hover:text-emerald-400"
                        }`}
                        title={sk.is_mastered ? "Mastered" : "Mark as mastered"}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(editingId === sk.id ? null : sk.id);
                          setEditProf(sk.proficiency);
                          setEditEvidence(sk.evidence || "");
                        }}
                        className="rounded-lg p-1.5 text-slate-400 hover:text-cyan-400"
                        title="Edit skill"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(sk.id, sk.skill_name)}
                        className="rounded-lg p-1.5 text-slate-400 hover:text-rose-400"
                        title="Delete skill"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {sk.evidence && editingId !== sk.id && (
                    <p className="text-[11px] text-slate-400 line-clamp-2 italic">"{sk.evidence}"</p>
                  )}

                  {editingId === sk.id && (
                    <div className="space-y-2 pt-2 border-t border-white/10">
                      <select
                        value={editProf}
                        onChange={(e) => setEditProf(e.target.value as any)}
                        className="w-full rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1 text-xs text-white"
                      >
                        <option value="Beginner">Beginner</option>
                        <option value="Intermediate">Intermediate</option>
                        <option value="Advanced">Advanced</option>
                      </select>
                      <input
                        type="text"
                        value={editEvidence}
                        onChange={(e) => setEditEvidence(e.target.value)}
                        placeholder="Add learning evidence..."
                        className="w-full rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleUpdate(sk.id)}
                        className="ai-button py-1 px-3 text-[11px]"
                      >
                        Save
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
