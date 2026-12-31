import { cn } from "@/utils/cn";
import { X } from "lucide-react";

interface SkillBadgeProps {
  name: string;
  variant?: "default" | "matched" | "related" | "missing" | "critical" | "high" | "medium" | "low";
  meta?: string;
  onRemove?: () => void;
  className?: string;
}

const STYLES: Record<string, string> = {
  default: "bg-slate-800/80 text-slate-200 border-white/10 dark:bg-slate-800/80",
  matched: "bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border-cyan-500/30",
  related: "bg-purple-500/12 text-purple-700 dark:text-purple-300 border-purple-500/30",
  missing: "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30",
  critical: "bg-rose-500/18 text-rose-700 dark:text-rose-300 border-rose-500/40",
  high: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35",
  medium: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/35",
  low: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",
};

export function SkillBadge({ name, variant = "default", meta, onRemove, className }: SkillBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        STYLES[variant] || STYLES.default,
        className
      )}
    >
      <span>{name}</span>
      {meta && (
        <span className="text-[10px] opacity-75 font-semibold border-l border-current/25 pl-1.5">
          {meta}
        </span>
      )}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="ml-0.5 rounded-full p-0.5 hover:bg-black/20 transition-colors"
          aria-label={`Remove ${name}`}
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </span>
  );
}
