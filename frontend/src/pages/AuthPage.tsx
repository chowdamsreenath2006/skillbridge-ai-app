import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { useAuth } from "@/hooks/useAuth";

const TARGET_ROLES = [
  "Data Scientist",
  "Software Developer",
  "Data Analyst",
  "Machine Learning Engineer",
  "Web Developer",
  "AI Engineer",
  "Cybersecurity Analyst",
  "Cloud Engineer",
  "DevOps Engineer",
  "Business Analyst",
];

export function AuthPage() {
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<"login" | "register">(
    searchParams.get("mode") === "register" ? "register" : "login"
  );
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [targetRole, setTargetRole] = useState("Data Scientist");
  const [submitting, setSubmitting] = useState(false);

  const { login, register, loginDemo } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === "register") {
        await register(fullName, email, password, targetRole);
        toast.success("Account created! Welcome to SkillBridge AI.");
      } else {
        await login(email, password);
        toast.success("Welcome back!");
      }
      navigate("/dashboard");
    } catch (err: any) {
      toast.error(err.message || "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async () => {
    setSubmitting(true);
    try {
      await loginDemo();
      toast.success("Signed in as Demo Student (Aarav Sharma)");
      navigate("/dashboard");
    } catch (err: any) {
      toast.error(err.message || "Demo login failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[#050814] bg-grid relative overflow-hidden">
      <div className="pointer-events-none absolute -top-28 left-1/3 h-80 w-80 rounded-full bg-cyan-500/15 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 right-1/4 h-80 w-80 rounded-full bg-purple-600/20 blur-3xl" />

      <Link to="/" className="mb-8 relative z-10">
        <BrandLogo />
      </Link>

      <div className="w-full max-w-md glass-card p-7 relative z-10 border-white/15 space-y-6">
        <div className="text-center space-y-1.5">
          <h1 className="font-display text-2xl font-bold text-white">
            {mode === "login" ? "Welcome Back" : "Create Student Account"}
          </h1>
          <p className="text-xs text-slate-400">
            {mode === "login"
              ? "Sign in to access your skill gap dashboard and learning roadmap."
              : "Start identifying your exact skill gaps with AI."}
          </p>
        </div>

        <div className="grid grid-cols-2 rounded-xl bg-slate-950/60 p-1 border border-white/10">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`rounded-lg py-2 text-xs font-semibold transition-all ${
              mode === "login" ? "bg-gradient-to-r from-cyan-500 to-blue-600 text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`rounded-lg py-2 text-xs font-semibold transition-all ${
              mode === "register" ? "bg-gradient-to-r from-cyan-500 to-blue-600 text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Priya Nair"
                className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@university.edu"
              className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
            />
          </div>

          {mode === "register" && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Target Job Role</label>
              <select
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
              >
                {TARGET_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
          )}

          <button type="submit" disabled={submitting} className="ai-button w-full py-2.5">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            {mode === "login" ? "Sign In" : "Create Account"}
          </button>
        </form>

        <div className="relative flex items-center justify-center">
          <span className="w-full border-t border-white/10" />
          <span className="bg-[#0b1022] px-3 text-[11px] uppercase tracking-wider text-slate-500">or</span>
          <span className="w-full border-t border-white/10" />
        </div>

        <button
          type="button"
          onClick={handleDemo}
          disabled={submitting}
          className="ai-button-outline w-full py-2.5 border-purple-400/35 text-purple-200 hover:border-purple-400"
        >
          <Sparkles className="h-4 w-4 text-purple-400" />
          Explore Instant Demo Dashboard
        </button>
      </div>
    </div>
  );
}
