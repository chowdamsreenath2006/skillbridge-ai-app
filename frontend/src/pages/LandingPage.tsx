import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BrainCircuit,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileSearch,
  GitCompare,
  Layers,
  Map,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { useAuth } from "@/hooks/useAuth";

const FEATURES = [
  {
    icon: FileSearch,
    title: "AI Resume Parsing",
    desc: "Upload PDF or DOCX resumes to extract skills, education, projects, experience, and completeness scores automatically.",
  },
  {
    icon: BrainCircuit,
    title: "Semantic Skill Matching",
    desc: "Understands synonyms and related competencies like ML ↔ Machine Learning, JS ↔ JavaScript, and Pandas → Data Analysis.",
  },
  {
    icon: GitCompare,
    title: "Gap Priority Engine",
    desc: "Separates Matched, Related, and Missing skills classified as Critical, High, Medium, or Low with role-specific explanations.",
  },
  {
    icon: Target,
    title: "Zero-Repetition Courses",
    desc: "Recommends real verified courses focused exclusively on missing gaps—never wasting time re-teaching what you already know.",
  },
  {
    icon: Map,
    title: "Personalized Roadmaps",
    desc: "Generates week-by-week prerequisite-ordered study plans with milestones, pacing controls, and completion tracking.",
  },
  {
    icon: TrendingUp,
    title: "Before vs After Analytics",
    desc: "Track real job readiness score improvements, study hours saved, and skills acquired dynamically over time.",
  },
];

const ROLES = [
  "Software Developer",
  "Data Scientist",
  "Data Analyst",
  "Machine Learning Engineer",
  "Web Developer",
  "AI Engineer",
  "Cybersecurity Analyst",
  "Cloud Engineer",
  "DevOps Engineer",
  "Business Analyst",
];

const SAMPLE_COURSES = [
  { provider: "Coursera", title: "Machine Learning Specialization", hours: "32 hrs", fills: "ML, Feature Engineering, Model Evaluation" },
  { provider: "Kaggle Learn", title: "Intro to Deep Learning", hours: "4 hrs", fills: "Deep Learning, TensorFlow" },
  { provider: "Microsoft Learn", title: "Azure Fundamentals & Containers", hours: "10 hrs", fills: "Azure, Docker, Cloud Security" },
  { provider: "freeCodeCamp", title: "Information Security Certification", hours: "18 hrs", fills: "OWASP, Penetration Testing" },
];

const FAQS = [
  {
    q: "Does SkillBridge AI require a paid OpenAI or external API key?",
    a: "No! All resume parsing, skill extraction, semantic similarity matching (TF-IDF + curated ontology, with optional Sentence Transformers), course ranking, and roadmap generation run 100% locally.",
  },
  {
    q: "How does it avoid repeating skills I already know?",
    a: "Our recommendation engine checks every course's skill graph against your matched skills. Courses with high overlap against skills you already possess are penalized or excluded.",
  },
  {
    q: "Which resume file formats are supported?",
    a: "You can drag and drop PDF and DOCX files (up to 5 MB), paste resume text directly, or explore instantly using the pre-loaded Demo Dashboard.",
  },
  {
    q: "Are the recommended course URLs real?",
    a: "Yes. Every course in our curated catalog links directly to real platforms including Coursera, edX, Udemy, NPTEL, freeCodeCamp, Kaggle Learn, Microsoft Learn, Google Skills, and AWS Skill Builder.",
  },
];

export function LandingPage() {
  const { user, loginDemo } = useAuth();
  const navigate = useNavigate();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [demoLoading, setDemoLoading] = useState(false);

  const handleTryDemo = async () => {
    if (user) {
      navigate("/dashboard");
      return;
    }
    setDemoLoading(true);
    try {
      await loginDemo();
      toast.success("Welcome to the SkillBridge AI Demo Dashboard!");
      navigate("/dashboard");
    } catch (err: any) {
      toast.error(err.message || "Unable to launch demo right now.");
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050814] text-slate-100 bg-grid overflow-x-hidden">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#050814]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/">
            <BrandLogo />
          </Link>
          <nav className="hidden md:flex items-center gap-7 text-sm text-slate-300">
            <a href="#features" className="hover:text-cyan-400 transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-cyan-400 transition-colors">How It Works</a>
            <a href="#roles" className="hover:text-cyan-400 transition-colors">Roles</a>
            <a href="#faq" className="hover:text-cyan-400 transition-colors">FAQ</a>
          </nav>
          <div className="flex items-center gap-2.5">
            {user ? (
              <Link to="/dashboard" className="ai-button py-2 px-4 text-xs sm:text-sm">
                Open Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link to="/auth" className="ai-button-outline py-2 px-4 text-xs sm:text-sm">
                  Sign In
                </Link>
                <button onClick={handleTryDemo} disabled={demoLoading} className="ai-button py-2 px-4 text-xs sm:text-sm">
                  {demoLoading ? "Loading..." : "Try Demo"}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative mx-auto max-w-7xl px-4 pt-16 pb-20 sm:px-6 lg:px-8 lg:pt-24">
        <div className="pointer-events-none absolute -top-24 left-1/4 h-72 w-72 rounded-full bg-cyan-500/15 blur-3xl" />
        <div className="pointer-events-none absolute top-12 right-1/4 h-80 w-80 rounded-full bg-purple-600/20 blur-3xl" />

        <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3.5 py-1.5 text-xs font-semibold text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              AI-Powered Career Intelligence Platform
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08]">
              Your Skills. Your Career.{" "}
              <span className="gradient-text">Your Future.</span>
            </h1>

            <p className="text-base sm:text-lg text-slate-300/90 max-w-xl leading-relaxed">
              Discover your skill gaps, eliminate unnecessary learning, and prepare smarter for
              your dream job with AI-powered personalized learning.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link to={user ? "/dashboard" : "/auth?mode=register"} className="ai-button px-6 py-3">
                Get Started
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button onClick={handleTryDemo} disabled={demoLoading} className="ai-button-outline px-6 py-3">
                <FileSearch className="h-4 w-4 text-cyan-400" />
                Analyze My Resume
              </button>
              <a href="#features" className="ai-button-outline px-5 py-3">
                Explore Features
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-3 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-cyan-400" /> No Paid API Required
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-purple-400" /> 10 Preset Job Roles
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Real Verified Courses
              </span>
            </div>
          </motion.div>

          {/* Animated AI Dashboard Preview */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.65, delay: 0.1 }}
            className="lg:col-span-6"
          >
            <div className="glass-card relative p-5 sm:p-6 border border-cyan-400/20 shadow-glow">
              <div className="flex items-center justify-between border-b border-white/10 pb-3.5 mb-5">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  <span className="ml-2 text-xs font-medium text-slate-400">
                    SkillBridge Gap Analyzer • Data Scientist
                  </span>
                </div>
                <span className="rounded-full bg-cyan-500/15 border border-cyan-400/30 px-2.5 py-0.5 text-[10px] font-semibold text-cyan-300">
                  Live AI Preview
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 mb-5">
                <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
                  <p className="text-[11px] text-slate-400">Job Readiness</p>
                  <p className="mt-1 font-display text-2xl font-bold gradient-text">68%</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
                  <p className="text-[11px] text-slate-400">Hours Saved</p>
                  <p className="mt-1 font-display text-2xl font-bold text-emerald-400">24h</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
                  <p className="text-[11px] text-slate-400">Gaps Found</p>
                  <p className="mt-1 font-display text-2xl font-bold text-rose-400">3</p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/10 p-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-semibold text-cyan-300">Matched Skills (Skipped in courses)</span>
                    <span className="text-[10px] text-cyan-400">Semantic 100%</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {["Python", "SQL", "Data Visualization"].map((s) => (
                      <span key={s} className="rounded-full bg-cyan-500/20 px-2.5 py-0.5 text-[11px] text-cyan-200">{s}</span>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-purple-500/25 bg-purple-500/10 p-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-semibold text-purple-300">Related Bridgeable Skills</span>
                    <span className="text-[10px] text-purple-300">Ontology Match</span>
                  </div>
                  <div className="flex items-center gap-2 text-purple-200">
                    <span className="rounded-full bg-purple-500/20 px-2.5 py-0.5 text-[11px]">Pandas</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                    <span className="rounded-full bg-purple-500/20 px-2.5 py-0.5 text-[11px]">Data Analysis</span>
                  </div>
                </div>

                <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-semibold text-rose-300">Missing Critical Skills</span>
                    <span className="text-[10px] text-rose-300">Prioritized</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {["Machine Learning", "Statistical Analysis", "Deep Learning"].map((s) => (
                      <span key={s} className="rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[11px] text-rose-200">{s}</span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 border-t border-white/10">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <p className="text-xs font-bold uppercase tracking-widest text-cyan-400">Platform Capabilities</p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold">
            Built for Smarter Career Preparation
          </h2>
          <p className="mt-3 text-slate-400 text-sm sm:text-base">
            Every workflow runs on real NLP parsing, ontology normalization, and persistent SQLite storage.
          </p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="glass-card-hover p-6 space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-purple-500/20 border border-cyan-400/25 text-cyan-400">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="font-display text-lg font-bold text-white">{title}</h3>
              <p className="text-sm text-slate-400 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 border-t border-white/10">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <p className="text-xs font-bold uppercase tracking-widest text-purple-400">How It Works</p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold">
            From Resume to Job-Ready in 4 Steps
          </h2>
        </div>
        <div className="grid gap-5 md:grid-cols-4">
          {[
            { step: "01", title: "Upload Resume", desc: "Drag & drop PDF or DOCX. Our parser extracts skills, projects, and education." },
            { step: "02", title: "Pick Target Job", desc: "Choose from 10 preset roles or paste/upload any live job description." },
            { step: "03", title: "Analyze Gaps", desc: "Semantic matching detects Matched, Related, and prioritized Missing skills." },
            { step: "04", title: "Follow Roadmap", desc: "Take curated gap-closing courses and track your readiness jump live." },
          ].map((item) => (
            <div key={item.step} className="glass-card p-6 relative">
              <span className="font-display text-3xl font-extrabold gradient-text">{item.step}</span>
              <h3 className="mt-3 font-display text-lg font-bold text-white">{item.title}</h3>
              <p className="mt-2 text-sm text-slate-400">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Benefits */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="glass-card p-8 sm:p-10 grid gap-8 md:grid-cols-3 border-cyan-500/20">
          <div className="flex gap-4">
            <Clock className="h-8 w-8 shrink-0 text-cyan-400" />
            <div>
              <h3 className="font-display font-bold text-white">Save Weeks of Study Time</h3>
              <p className="mt-1 text-sm text-slate-400">Skip redundant introductory courses covering skills already proven on your resume.</p>
            </div>
          </div>
          <div className="flex gap-4">
            <Zap className="h-8 w-8 shrink-0 text-purple-400" />
            <div>
              <h3 className="font-display font-bold text-white">Bridge Jargon Mismatches</h3>
              <p className="mt-1 text-sm text-slate-400">Synonym mapping aligns course syllabi and job descriptions accurately.</p>
            </div>
          </div>
          <div className="flex gap-4">
            <ShieldCheck className="h-8 w-8 shrink-0 text-emerald-400" />
            <div>
              <h3 className="font-display font-bold text-white">Private & Persistent</h3>
              <p className="mt-1 text-sm text-slate-400">Hashed passwords, isolated user profiles, and private non-public resume storage.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Supported Job Roles */}
      <section id="roles" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 border-t border-white/10">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <p className="text-xs font-bold uppercase tracking-widest text-cyan-400">Preset Career Tracks</p>
          <h2 className="mt-2 font-display text-3xl font-bold">10 Supported Target Roles</h2>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          {ROLES.map((role) => (
            <div
              key={role}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-slate-900/60 px-4 py-2 text-sm text-slate-200 hover:border-cyan-400/40 hover:text-cyan-300 transition-colors"
            >
              <Briefcase className="h-3.5 w-3.5 text-cyan-400" />
              {role}
            </div>
          ))}
        </div>
      </section>

      {/* Course Preview */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 border-t border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-purple-400">Curated Catalog</p>
            <h2 className="mt-2 font-display text-3xl font-bold">Verified Course Sources</h2>
          </div>
          <button onClick={handleTryDemo} className="ai-button-outline self-start">
            View Recommendations <ArrowRight className="h-4 w-4" />
          </button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SAMPLE_COURSES.map((c) => (
            <div key={c.title} className="glass-card p-5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-cyan-400">{c.provider}</span>
                <span className="text-slate-400">{c.hours}</span>
              </div>
              <h3 className="font-display text-sm font-bold text-white">{c.title}</h3>
              <p className="text-xs text-slate-400 flex items-start gap-1.5">
                <Layers className="h-3.5 w-3.5 shrink-0 text-purple-400 mt-0.5" />
                <span>{c.fills}</span>
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl px-4 py-16 sm:px-6 border-t border-white/10">
        <h2 className="text-center font-display text-3xl font-bold mb-10">Frequently Asked Questions</h2>
        <div className="space-y-3">
          {FAQS.map((item, idx) => (
            <div key={item.q} className="glass-card overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-semibold text-white"
              >
                <span>{item.q}</span>
                <ChevronDown className={`h-4 w-4 text-cyan-400 transition-transform ${openFaq === idx ? "rotate-180" : ""}`} />
              </button>
              {openFaq === idx && (
                <div className="px-5 pb-4 text-sm text-slate-400 leading-relaxed">{item.a}</div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <BrandLogo />
          <p className="text-xs text-slate-500">
            © {new Date().getFullYear()} SkillBridge AI — Smart Skill Gap Analyzer & Personalized Learning Platform.
          </p>
        </div>
      </footer>
    </div>
  );
}
