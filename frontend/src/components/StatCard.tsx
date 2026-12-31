import { cn } from "@/utils/cn";
import type { LucideIcon } from "lucide-react";

interface StatCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: LucideIcon;
  accent?: "cyan" | "purple" | "blue" | "emerald" | "rose" | "amber";
}

const ACCENT_MAP = {
  cyan: "from-cyan-500/20 to-cyan-500/5 text-cyan-400 border-cyan-500/25",
  purple: "from-purple-500/20 to-purple-500/5 text-purple-400 border-purple-500/25",
  blue: "from-blue-500/20 to-blue-500/5 text-blue-400 border-blue-500/25",
  emerald: "from-emerald-500/20 to-emerald-500/5 text-emerald-400 border-emerald-500/25",
  rose: "from-rose-500/20 to-rose-500/5 text-rose-400 border-rose-500/25",
  amber: "from-amber-500/20 to-amber-500/5 text-amber-400 border-amber-500/25",
};

export function StatCard({ label, value, sublabel, icon: Icon, accent = "cyan" }: StatCardProps) {
  return (
    <div className="glass-card-hover p-5 flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {label}
        </span>
        <div
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-gradient-to-br",
            ACCENT_MAP[accent]
          )}
        >
          <Icon className="h-4.5 w-4.5" />
        </div>
      </div>
      <div>
        <div className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {value}
        </div>
        {sublabel && (
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">{sublabel}</p>
        )}
      </div>
    </div>
  );
}
