import { X, Clock } from "lucide-react";
import { formatTime, classNames } from "../../../lib/utils";

interface Props {
  courseCode: string;
  answered: number;
  total: number;
  timeLeft: number;
  onExit: () => void;
  onSubmit: () => void;
  submitting?: boolean;
}

export default function QuizTopBar({
  courseCode,
  answered,
  total,
  timeLeft,
  onExit,
  onSubmit,
  submitting,
}: Props) {
  const isWarning = timeLeft < 300; // 5 minutes
  const isCritical = timeLeft < 60;

  return (
    <div className="sticky top-0 z-20 border-b border-bg-border bg-bg-secondary/95 backdrop-blur-md pt-safe">
      <div className="max-w-3xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
        <button
          onClick={onExit}
          className="flex items-center gap-1.5 h-10 px-3 rounded-lg text-sm font-semibold text-text-secondary hover:text-brand-danger hover:bg-brand-danger/10 transition"
          aria-label="Exit quiz"
        >
          <X size={18} />
          <span className="hidden sm:inline">Exit</span>
        </button>

        <div className="flex flex-col items-center min-w-0">
          <div
            className={classNames(
              "flex items-center gap-1.5 text-lg font-bold tabular-nums leading-none",
              isWarning ? "text-brand-danger" : "text-text-primary",
              isCritical && "animate-pulse"
            )}
            role="timer"
            aria-label={`Time left ${formatTime(timeLeft)}`}
          >
            <Clock size={16} className={isWarning ? "" : "text-text-muted"} />
            {formatTime(timeLeft)}
          </div>
          <div className="text-xs text-text-muted font-medium mt-1 truncate">
            {courseCode} · {answered}/{total} answered
          </div>
        </div>

        <button
          onClick={onSubmit}
          disabled={submitting}
          className="h-10 px-4 rounded-lg bg-brand-primary text-white text-sm font-semibold hover:opacity-90 transition disabled:opacity-50"
        >
          {submitting ? "Saving…" : "Submit"}
        </button>
      </div>

      {/* Answered progress */}
      <div className="h-1 bg-bg-tertiary">
        <div
          className="h-full bg-brand-primary transition-all duration-300"
          style={{ width: `${total ? (answered / total) * 100 : 0}%` }}
        />
      </div>
    </div>
  );
}
