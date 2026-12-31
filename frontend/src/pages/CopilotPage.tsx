import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  BookOpenCheck,
  Bot,
  Briefcase,
  Check,
  Copy,
  Database,
  ExternalLink,
  FileSearch,
  GitCompare,
  Layers,
  Loader2,
  Map,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/services/api";
import type { RagCitation, RagMessage, RagStatus } from "@/types";
import { cn } from "@/utils/cn";

const DOC_TYPE_META: Record<string, { label: string; icon: any; color: string }> = {
  resume: { label: "Your Resume", icon: FileSearch, color: "text-cyan-400 border-cyan-500/30 bg-cyan-500/10" },
  student_skill: { label: "Saved Skill", icon: Layers, color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10" },
  gap_analysis: { label: "Gap Analysis", icon: GitCompare, color: "text-rose-400 border-rose-500/30 bg-rose-500/10" },
  course: { label: "Course Catalog", icon: BookOpenCheck, color: "text-purple-400 border-purple-500/30 bg-purple-500/10" },
  roadmap: { label: "Roadmap", icon: Map, color: "text-amber-400 border-amber-500/30 bg-amber-500/10" },
  job_role: { label: "Job Benchmark", icon: Briefcase, color: "text-blue-400 border-blue-500/30 bg-blue-500/10" },
  skill_ontology: { label: "Skill Ontology", icon: Database, color: "text-slate-300 border-white/15 bg-white/5" },
};

function renderInlineFormatted(text: string, onSelectCite?: (num: number) => void) {
  // Split bold **...**, inline code `...`, italic *...*, and citations [1]
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[\d+\])/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={idx} className="rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-cyan-300 font-mono">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (/^\[\d+\]$/.test(part)) {
      const num = Number(part.slice(1, -1));
      return (
        <button
          key={idx}
          type="button"
          onClick={() => onSelectCite?.(num)}
          className="mx-0.5 inline-flex items-center rounded border border-cyan-400/40 bg-cyan-500/15 px-1.5 py-0 text-[10px] font-bold text-cyan-300 hover:bg-cyan-500/30 transition-colors align-baseline"
          title={`Inspect source ${part}`}
        >
          {part}
        </button>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedRagAnswer({
  content,
  onSelectCite,
}: {
  content: string;
  onSelectCite?: (num: number) => void;
}) {
  const lines = content.split("\n");
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-slate-200">
      {lines.map((raw, idx) => {
        const line = raw.trim();
        if (!line) return <div key={idx} className="h-1" />;
        if (line.startsWith("### ")) {
          return (
            <h4 key={idx} className="font-display text-sm font-bold text-cyan-300 pt-1">
              {renderInlineFormatted(line.slice(4), onSelectCite)}
            </h4>
          );
        }
        if (raw.startsWith("  - ") || raw.startsWith("    - ")) {
          return (
            <div key={idx} className="pl-6 flex gap-2 text-xs text-slate-300">
              <span className="text-purple-400 mt-0.5">•</span>
              <div>{renderInlineFormatted(line.slice(2), onSelectCite)}</div>
            </div>
          );
        }
        if (line.startsWith("- ")) {
          return (
            <div key={idx} className="pl-2 flex gap-2 text-xs sm:text-sm">
              <span className="text-cyan-400 mt-0.5">•</span>
              <div>{renderInlineFormatted(line.slice(2), onSelectCite)}</div>
            </div>
          );
        }
        return <p key={idx} className="text-xs sm:text-sm">{renderInlineFormatted(line, onSelectCite)}</p>;
      })}
    </div>
  );
}

export function CopilotPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState<"chat" | "inspector">("chat");
  const [status, setStatus] = useState<RagStatus | null>(null);
  const [messages, setMessages] = useState<RagMessage[]>([]);
  const [selectedCitations, setSelectedCitations] = useState<RagCitation[]>([]);
  const [highlightedCite, setHighlightedCite] = useState<number | null>(null);
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const [reindexing, setReindexing] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  // Knowledge Base Inspector state
  const [searchQuery, setSearchQuery] = useState("");
  const [docTypeFilter, setDocTypeFilter] = useState("all");
  const [searchResults, setSearchResults] = useState<RagCitation[]>([]);
  const [searching, setSearching] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const autoAskedRef = useRef(false);

  const loadInitial = async () => {
    try {
      const [st, hist] = await Promise.all([api.getRagStatus(), api.getRagHistory()]);
      setStatus(st);
      setMessages(hist);
      const lastAssistant = [...hist].reverse().find((m) => m.role === "assistant" && m.citations?.length);
      if (lastAssistant) setSelectedCitations(lastAssistant.citations);
    } catch (err: any) {
      toast.error(err.message || "Failed to initialize RAG Copilot.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    const qParam = searchParams.get("q");
    if (!loading && qParam && !autoAskedRef.current) {
      autoAskedRef.current = true;
      setSearchParams({}, { replace: true });
      handleAsk(qParam);
    }
  }, [loading, searchParams]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending]);

  const handleAsk = async (text?: string) => {
    const q = (text ?? question).trim();
    if (!q || sending) return;
    setQuestion("");
    setSending(true);
    setHighlightedCite(null);

    try {
      const res = await api.chatRag({ question: q, top_k: 6 });
      setMessages((prev) => [...prev, res.user_message, res.assistant_message]);
      setSelectedCitations(res.assistant_message.citations || []);
      if (status) {
        setStatus({ ...status, suggested_prompts: res.suggested_prompts });
      }
    } catch (err: any) {
      toast.error(err.message || "RAG query failed.");
    } finally {
      setSending(false);
    }
  };

  const handleReindex = async () => {
    setReindexing(true);
    try {
      const res = await api.reindexRag();
      toast.success(`Reindexed ${res.total_chunks} knowledge chunks!`);
      const st = await api.getRagStatus();
      setStatus(st);
    } catch (err: any) {
      toast.error(err.message || "Reindex failed.");
    } finally {
      setReindexing(false);
    }
  };

  const handleClear = async () => {
    try {
      await api.clearRagHistory();
      setMessages([]);
      setSelectedCitations([]);
      toast.success("Conversation history cleared.");
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleFeedback = async (msgId: number, helpful: boolean) => {
    try {
      await api.sendRagFeedback(msgId, helpful);
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, helpful } : m)));
      toast.success(helpful ? "Thanks for the feedback!" : "Noted — we'll keep improving retrieval.");
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleCopy = (msg: RagMessage) => {
    navigator.clipboard.writeText(msg.content).catch(() => {});
    setCopiedId(msg.id);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleSearchChunks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const res = await api.searchRag({
        query: searchQuery.trim(),
        top_k: 10,
        doc_types: docTypeFilter === "all" ? undefined : [docTypeFilter],
      });
      setSearchResults(res.results);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSearching(false);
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
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-cyan-400">
            <Sparkles className="h-3.5 w-3.5" />
            Hybrid RAG • {status?.retrieval_mode.replace(/_/g, " ")} • {status?.total_chunks || 0} Chunks Indexed
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            AI Career Copilot
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Citation-grounded Q&A over your resume, saved skills, gap analysis, roadmap, and verified course catalog.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-slate-950/60 p-1 border border-white/10">
            <button
              type="button"
              onClick={() => setTab("chat")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                tab === "chat" ? "bg-gradient-to-r from-cyan-500 to-purple-600 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              Copilot Chat
            </button>
            <button
              type="button"
              onClick={() => setTab("inspector")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                tab === "inspector" ? "bg-gradient-to-r from-cyan-500 to-purple-600 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              Knowledge Base
            </button>
          </div>
          <button
            type="button"
            onClick={handleReindex}
            disabled={reindexing}
            className="ai-button-outline py-2 px-3.5 text-xs"
          >
            {reindexing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Reindex
          </button>
          {tab === "chat" && messages.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2 text-rose-400 hover:bg-rose-500/20"
              title="Clear chat history"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Telemetry Strip */}
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        <div className="glass-card px-4 py-3 flex items-center justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Indexed Chunks</p>
            <p className="font-display text-xl font-bold text-white">{status?.total_chunks || 0}</p>
          </div>
          <Database className="h-5 w-5 text-cyan-400" />
        </div>
        <div className="glass-card px-4 py-3 flex items-center justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Private User Chunks</p>
            <p className="font-display text-xl font-bold text-emerald-400">{status?.private_user_chunks || 0}</p>
          </div>
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
        </div>
        <div className="glass-card px-4 py-3 flex items-center justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Generator</p>
            <p className="font-display text-sm font-bold text-purple-300 mt-0.5 truncate">
              {status?.generator_mode === "grounded_local" ? "Grounded Local" : status?.generator_mode}
            </p>
          </div>
          <Bot className="h-5 w-5 text-purple-400" />
        </div>
        <div className="glass-card px-4 py-3 flex items-center justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Target Role</p>
            <p className="font-display text-sm font-bold text-cyan-300 mt-0.5 truncate">{status?.target_role}</p>
          </div>
          <Briefcase className="h-5 w-5 text-blue-400" />
        </div>
      </div>

      {tab === "chat" ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Chat Panel */}
          <div className="lg:col-span-8 glass-card flex flex-col h-[620px] overflow-hidden border-cyan-500/20">
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center gap-5 px-4">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/25 to-purple-600/25 border border-cyan-400/30 text-cyan-400 shadow-glow">
                    <Bot className="h-8 w-8" />
                  </div>
                  <div className="max-w-md space-y-1.5">
                    <h2 className="font-display text-xl font-bold text-white">
                      Ask Anything About Your Career Readiness
                    </h2>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Every response is retrieved live from your private resume, skill gaps, roadmap, and curated course catalog with clickable inline citations.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 max-w-2xl">
                    {(status?.suggested_prompts || []).map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => handleAsk(prompt)}
                        className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs text-slate-200 hover:border-cyan-400/45 hover:bg-cyan-500/10 hover:text-cyan-200 transition-all text-left"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn("flex flex-col gap-1.5", msg.role === "user" ? "items-end" : "items-start")}
                  >
                    <div
                      className={cn(
                        "max-w-[92%] rounded-2xl px-4 py-3.5",
                        msg.role === "user"
                          ? "bg-gradient-to-r from-cyan-500/90 to-blue-600/90 text-white text-sm"
                          : "border border-white/10 bg-slate-950/65 text-slate-200 w-full"
                      )}
                    >
                      {msg.role === "user" ? (
                        <p>{msg.content}</p>
                      ) : (
                        <FormattedRagAnswer
                          content={msg.content}
                          onSelectCite={(num) => {
                            setSelectedCitations(msg.citations || []);
                            setHighlightedCite(num);
                          }}
                        />
                      )}
                    </div>

                    {msg.role === "assistant" && (
                      <div className="flex flex-wrap items-center gap-2 px-1 text-[11px] text-slate-400">
                        <span>{msg.citations?.length || 0} sources</span>
                        {msg.latency_ms !== undefined && <span>• {msg.latency_ms} ms</span>}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCitations(msg.citations || []);
                            setHighlightedCite(null);
                          }}
                          className="text-cyan-400 hover:underline"
                        >
                          Inspect Sources
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(msg)}
                          className="inline-flex items-center gap-1 hover:text-white"
                          title="Copy answer"
                        >
                          {copiedId === msg.id ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFeedback(msg.id, true)}
                          className={cn("hover:text-emerald-400", msg.helpful === true && "text-emerald-400")}
                          title="Helpful"
                        >
                          <ThumbsUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFeedback(msg.id, false)}
                          className={cn("hover:text-rose-400", msg.helpful === false && "text-rose-400")}
                          title="Needs improvement"
                        >
                          <ThumbsDown className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}

              {sending && (
                <div className="flex items-center gap-2 text-xs text-cyan-300 rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-4 py-3 w-fit">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Retrieving relevant chunks & synthesizing grounded answer...
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAsk();
              }}
              className="border-t border-white/10 p-3 bg-slate-950/50 space-y-2"
            >
              {messages.length > 0 && (
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {(status?.suggested_prompts || []).slice(0, 3).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => handleAsk(p)}
                      className="shrink-0 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] text-slate-300 hover:border-cyan-400/40 hover:text-cyan-300"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={`Ask about ${status?.target_role || "your career"}, missing skills, resume, or free courses...`}
                  className="flex-1 rounded-xl border border-white/15 bg-slate-900/70 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
                />
                <button type="submit" disabled={sending || !question.trim()} className="ai-button px-4 py-2.5">
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </form>
          </div>

          {/* Right Live Citations Inspector */}
          <div className="lg:col-span-4 glass-card flex flex-col h-[620px] overflow-hidden">
            <div className="border-b border-white/10 px-4 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-purple-400" />
                <h2 className="font-display text-sm font-bold text-white">Retrieved Citations</h2>
              </div>
              <span className="rounded-full bg-purple-500/15 border border-purple-400/30 px-2 py-0.5 text-[10px] font-semibold text-purple-300">
                {selectedCitations.length} chunks
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
              {selectedCitations.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-4 text-xs text-slate-500 gap-2">
                  <ShieldCheck className="h-6 w-6 text-slate-600" />
                  <p>Ask a question to inspect the exact retrieved chunks backing every AI answer.</p>
                </div>
              ) : (
                selectedCitations.map((c, idx) => {
                  const meta = DOC_TYPE_META[c.doc_type] || DOC_TYPE_META.skill_ontology;
                  const Icon = meta.icon;
                  const isHighlighted = highlightedCite === idx + 1;
                  return (
                    <div
                      key={`${c.chunk_id}_${idx}`}
                      className={cn(
                        "rounded-xl border p-3 space-y-1.5 transition-all",
                        isHighlighted
                          ? "border-cyan-400 bg-cyan-500/15 shadow-glow"
                          : "border-white/10 bg-slate-950/45"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn("inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold", meta.color)}>
                          <Icon className="h-3 w-3" />
                          [{idx + 1}] {meta.label}
                        </span>
                        <span className="text-[11px] font-bold text-cyan-400">{c.score}%</span>
                      </div>
                      <p className="text-xs font-semibold text-white leading-snug">{c.title}</p>
                      <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-4">{c.snippet}</p>
                      {c.metadata?.url && (
                        <a
                          href={c.metadata.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-400 hover:underline pt-1"
                        >
                          Open Course <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Knowledge Base Semantic Search Inspector */
        <div className="space-y-5">
          <div className="glass-card p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-white">Chunk Distribution by Source</h2>
            <div className="grid gap-2.5 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
              {Object.entries(status?.breakdown || {}).map(([docType, count]) => {
                const meta = DOC_TYPE_META[docType] || DOC_TYPE_META.skill_ontology;
                const Icon = meta.icon;
                return (
                  <div key={docType} className={cn("rounded-xl border p-3 flex items-center justify-between", meta.color)}>
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="text-xs font-semibold truncate">{meta.label}</span>
                    </div>
                    <span className="font-display text-lg font-bold">{count}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSearchChunks} className="glass-card p-5 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Test hybrid semantic retrieval (e.g. ML pipelines, ReactJS, resume projects)..."
                className="w-full rounded-xl border border-white/15 bg-slate-950/60 pl-9 pr-4 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <select
              value={docTypeFilter}
              onChange={(e) => setDocTypeFilter(e.target.value)}
              className="rounded-xl border border-white/15 bg-slate-950 px-3 py-2.5 text-xs text-white"
            >
              <option value="all">All Sources</option>
              <option value="resume">Resume</option>
              <option value="student_skill">Saved Skills</option>
              <option value="gap_analysis">Gap Analysis</option>
              <option value="course">Courses</option>
              <option value="roadmap">Roadmap</option>
              <option value="job_role">Job Benchmarks</option>
              <option value="skill_ontology">Skill Ontology</option>
            </select>
            <button type="submit" disabled={searching} className="ai-button py-2.5 px-5 text-xs">
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              Retrieve Chunks
            </button>
          </form>

          {searchResults.length > 0 && (
            <div className="grid gap-3 md:grid-cols-2">
              {searchResults.map((c, idx) => {
                const meta = DOC_TYPE_META[c.doc_type] || DOC_TYPE_META.skill_ontology;
                const Icon = meta.icon;
                return (
                  <div key={`${c.chunk_id}_${idx}`} className="glass-card p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn("inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold", meta.color)}>
                        <Icon className="h-3 w-3" />
                        {meta.label}
                      </span>
                      <span className="text-xs font-bold text-cyan-400">{c.score}% match</span>
                    </div>
                    <h3 className="font-semibold text-sm text-white">{c.title}</h3>
                    <p className="text-xs text-slate-300 leading-relaxed">{c.snippet}</p>
                    {c.metadata?.url && (
                      <a
                        href={c.metadata.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-400 hover:underline"
                      >
                        Verified Course URL <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
