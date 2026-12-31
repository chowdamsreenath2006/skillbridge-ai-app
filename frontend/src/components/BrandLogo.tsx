import { Sparkles } from "lucide-react";
import { cn } from "@/utils/cn";

export function BrandLogo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5 select-none", className)}>
      <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 via-blue-500 to-purple-600 shadow-lg shadow-cyan-500/25">
        <Sparkles className="h-5 w-5 text-white" />
        <span className="absolute -inset-0.5 rounded-xl bg-gradient-to-br from-cyan-400 to-purple-600 opacity-30 blur-sm -z-10" />
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
            Skill<span className="gradient-text">Bridge</span>
            <span className="ml-1 rounded-md bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-400 border border-cyan-400/30">
              AI
            </span>
          </span>
          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
            Career Intelligence
          </span>
        </div>
      )}
    </div>
  );
}
