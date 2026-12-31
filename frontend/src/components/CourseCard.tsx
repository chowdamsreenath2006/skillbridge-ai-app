import { Bookmark, BookmarkCheck, CheckCircle2, Clock, ExternalLink, Sparkles, Star } from "lucide-react";
import type { CourseItem } from "@/types";
import { cn } from "@/utils/cn";
import { SkillBadge } from "./SkillBadge";

interface CourseCardProps {
  course: CourseItem;
  onToggleBookmark: (courseId: number) => void;
  onUpdateStatus: (courseId: number, status: "not_started" | "in_progress" | "completed") => void;
}

const PRIORITY_STYLE: Record<string, string> = {
  Critical: "bg-rose-500/15 text-rose-400 border-rose-500/30",
  High: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  Medium: "bg-blue-500/15 text-blue-400 border-blue-500/30",
  Low: "bg-slate-500/15 text-slate-400 border-slate-500/30",
};

export function CourseCard({ course, onToggleBookmark, onUpdateStatus }: CourseCardProps) {
  const isCompleted = course.progress_status === "completed";
  const isInProgress = course.progress_status === "in_progress";

  return (
    <div
      className={cn(
        "glass-card-hover flex flex-col justify-between p-5 gap-4 relative overflow-hidden",
        isCompleted && "border-emerald-500/35"
      )}
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-md bg-cyan-500/12 border border-cyan-500/25 px-2 py-0.5 text-[11px] font-semibold text-cyan-400">
              {course.provider}
            </span>
            {course.learning_priority && (
              <span
                className={cn(
                  "rounded-md border px-2 py-0.5 text-[11px] font-semibold",
                  PRIORITY_STYLE[course.learning_priority] || PRIORITY_STYLE.High
                )}
              >
                {course.learning_priority} Priority
              </span>
            )}
            <span className="rounded-md bg-white/5 border border-white/10 px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-300">
              {course.price_category}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onToggleBookmark(course.id)}
            className={cn(
              "rounded-lg p-1.5 transition-colors border",
              course.is_bookmarked
                ? "border-cyan-400/40 bg-cyan-500/15 text-cyan-400"
                : "border-white/10 text-slate-400 hover:text-cyan-400 hover:border-cyan-400/30"
            )}
            title={course.is_bookmarked ? "Remove bookmark" : "Bookmark course"}
          >
            {course.is_bookmarked ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
          </button>
        </div>

        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white leading-snug">
            {course.title}
          </h3>
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
            {course.description}
          </p>
        </div>

        {/* Relevance & quick meta */}
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          {course.relevance_score !== undefined && course.relevance_score !== null && (
            <span className="inline-flex items-center gap-1 font-semibold text-purple-400">
              <Sparkles className="h-3.5 w-3.5" />
              {course.relevance_score}% Match
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" />
            {course.duration_hours} hrs
          </span>
          <span className="rounded bg-white/5 px-1.5 py-0.5 text-[11px]">{course.level}</span>
          <span className="inline-flex items-center gap-1 text-amber-400">
            <Star className="h-3.5 w-3.5 fill-amber-400" />
            {course.rating.toFixed(1)}
          </span>
        </div>

        {/* Missing skills covered */}
        {course.missing_skills_covered && course.missing_skills_covered.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Fills Missing Skills
            </p>
            <div className="flex flex-wrap gap-1.5">
              {course.missing_skills_covered.map((sk) => (
                <SkillBadge key={sk} name={sk} variant="matched" className="text-[11px] px-2.5 py-0.5" />
              ))}
            </div>
          </div>
        )}

        {/* Skills taught fallback for full catalog view */}
        {(!course.missing_skills_covered || course.missing_skills_covered.length === 0) && (
          <div className="flex flex-wrap gap-1.5">
            {course.skills_taught.slice(0, 4).map((sk) => (
              <SkillBadge key={sk} name={sk} variant="default" className="text-[11px] px-2.5 py-0.5" />
            ))}
          </div>
        )}

        {course.reason && (
          <p className="rounded-xl bg-slate-950/35 border border-white/5 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
            {course.reason}
          </p>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
        <a
          href={course.url}
          target="_blank"
          rel="noopener noreferrer"
          className="ai-button flex-1 py-2 text-xs"
        >
          Open Course
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
        <button
          type="button"
          onClick={() =>
            onUpdateStatus(
              course.id,
              isCompleted ? "not_started" : isInProgress ? "completed" : "completed"
            )
          }
          className={cn(
            "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all",
            isCompleted
              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/20"
              : "border-white/15 bg-white/5 text-slate-700 dark:text-slate-200 hover:border-cyan-400/40 hover:text-cyan-400"
          )}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {isCompleted ? "Completed" : "Mark Done"}
        </button>
      </div>
    </div>
  );
}
