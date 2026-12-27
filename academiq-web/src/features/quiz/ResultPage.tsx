import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, Navigate, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  RotateCcw,
  Award,
  AlertTriangle,
  CloudOff,
} from "lucide-react";
import { useQuizStore } from "../../stores/quizStore";
import { useOutboxStore } from "../../stores/outboxStore";
import { useAuthStore } from "../../stores/authStore";
import { fetchTopics } from "../../services/topicService";
import { classNames, isPremium, shuffle } from "../../lib/utils";
import Button from "../../components/ui/Button";
import ReviewCard from "./components/ReviewCard";
import type { QuizResult } from "./quizResult";

type Tone = "success" | "brand" | "warning" | "danger";

function gradeFor(pct: number): { grade: string; message: string; tone: Tone } {
  if (pct >= 70) return { grade: "A", message: "Excellent work", tone: "success" };
  if (pct >= 60) return { grade: "B", message: "Good job", tone: "brand" };
  if (pct >= 50) return { grade: "C", message: "Fair, keep practicing", tone: "warning" };
  if (pct >= 45) return { grade: "D", message: "You passed, room to improve", tone: "warning" };
  return { grade: "F", message: "Don't give up, try again", tone: "danger" };
}

const TONE_STYLES: Record<Tone, string> = {
  success: "bg-brand-success/10 text-brand-success border-brand-success/30",
  brand: "bg-brand-primary/10 text-brand-primary border-brand-primary/30",
  warning: "bg-brand-warning/10 text-brand-warning border-brand-warning/30",
  danger: "bg-brand-danger/10 text-brand-danger border-brand-danger/30",
};

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (s === 0) return `${m}m`;
  return `${m}m ${s}s`;
}

type Filter = "all" | "incorrect" | "correct";

export default function ResultPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    quizId,
    courseId,
    courseCode,
    courseName,
    topicId,
    topicName,
    questions,
    answers,
    durationSeconds,
    timeTaken = null,
  } = (location.state ?? {}) as Partial<QuizResult>;

  const startQuiz = useQuizStore((s) => s.startQuiz);
  const unsent = useOutboxStore((s) => s.items.find((i) => i.id === quizId));
  const profile = useAuthStore((s) => s.profile);
  const premium = isPremium(profile);

  const [showReview, setShowReview] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");

  // This quiz is finished, so it must not be offered as "unfinished" any more.
  useEffect(() => {
    const quiz = useQuizStore.getState();
    if (quizId && quiz.sessionId === quizId) quiz.reset();
  }, [quizId]);

  const stats = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    let unanswered = 0;
    for (const q of questions ?? []) {
      const sel = answers?.[q.id];
      if (sel === undefined) unanswered++;
      else if (sel === q.correct_index) correct++;
      else wrong++;
    }
    const total = questions?.length ?? 0;
    const percentage = total > 0 ? Math.round((correct / total) * 100) : 0;
    return { correct, wrong, unanswered, total, percentage };
  }, [questions, answers]);

  // Chapters, so a Study Mode quiz can lead on to the next chapter.
  const { data: topics } = useQuery({
    queryKey: ["topics", courseId],
    queryFn: () => fetchTopics(courseId!),
    enabled: !!courseId && !!topicId && premium,
  });

  if (!questions || !answers) {
    return <Navigate to="/dashboard" replace />;
  }

  const { correct, wrong, unanswered, total, percentage } = stats;
  const { grade, message, tone } = gradeFor(percentage);

  const pctCorrect = total ? (correct / total) * 100 : 0;
  const pctWrong = total ? (wrong / total) * 100 : 0;
  const pctSkipped = Math.max(0, 100 - pctCorrect - pctWrong);

  const topicIndex = topics?.findIndex((t) => t.id === topicId) ?? -1;
  const nextTopic =
    topics && topicIndex >= 0 && topicIndex < topics.length - 1
      ? topics[topicIndex + 1]
      : null;

  const handleRetake = () => {
    if (!courseId || !courseCode || !courseName || !durationSeconds) return;
    startQuiz({
      courseId,
      courseCode,
      courseName,
      topicId: topicId ?? null,
      topicName: topicName ?? null,
      questions: shuffle(questions),
      durationSeconds,
    });
    navigate(`/quiz/${courseCode}`, { replace: true });
  };

  const filtered = questions
    .map((q, i) => ({ q, i }))
    .filter(({ q }) => {
      const sel = answers[q.id];
      const isCorrect = sel !== undefined && sel === q.correct_index;
      if (filter === "correct") return isCorrect;
      if (filter === "incorrect") return !isCorrect;
      return true;
    });

  return (
    <div className="min-h-screen bg-bg-primary pt-safe pb-safe">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-5 sm:py-10 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link
              to={courseCode ? `/courses/${courseCode}` : "/dashboard"}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-text-primary transition mb-3"
            >
              <ArrowLeft size={16} /> {courseCode ?? "Back"}
            </Link>
            <h1 className="text-xl sm:text-2xl font-bold text-text-primary">
              Quiz complete
            </h1>
            {(courseName || topicName) && (
              <p className="text-sm text-text-secondary mt-1 line-clamp-2">
                {topicName ?? courseName}
              </p>
            )}
          </div>
          <SavedState unsent={!!unsent} error={unsent?.error} />
        </div>

        {/* Score card: same language as the CGPA calculator */}
        <div className="rounded-2xl border border-bg-border bg-gradient-to-br from-brand-primary/10 via-bg-secondary to-bg-secondary p-6 sm:p-8 text-center">
          <div className="text-xs font-semibold text-text-muted uppercase tracking-wider">
            Your score
          </div>
          <div className="text-6xl font-black text-text-primary leading-none mt-3 tabular-nums">
            {percentage}
            <span className="text-3xl font-bold text-text-muted">%</span>
          </div>
          <div
            className={classNames(
              "inline-flex items-center gap-1.5 mt-4 px-4 py-1.5 rounded-full border text-sm font-semibold",
              TONE_STYLES[tone]
            )}
          >
            <Award size={16} />
            Grade {grade} · {message}
          </div>

          {/* Breakdown */}
          <div className="mt-6 max-w-sm mx-auto">
            <div className="h-2 rounded-full bg-bg-tertiary overflow-hidden flex">
              <div className="bg-brand-success h-full" style={{ width: `${pctCorrect}%` }} />
              <div className="bg-brand-danger/70 h-full" style={{ width: `${pctWrong}%` }} />
              <div className="bg-text-muted/30 h-full" style={{ width: `${pctSkipped}%` }} />
            </div>
            <p className="text-sm text-text-secondary mt-2.5">
              <strong className="text-text-primary">{correct}</strong> of {total} correct
            </p>
          </div>

          <div className="grid grid-cols-4 gap-2 mt-6 pt-5 border-t border-bg-border">
            <Stat label="Correct" value={correct} dot="bg-brand-success" />
            <Stat label="Wrong" value={wrong} dot="bg-brand-danger/70" />
            <Stat label="Skipped" value={unanswered} dot="bg-text-muted/40" />
            <Stat
              label="Time"
              value={timeTaken !== null ? formatDuration(timeTaken) : "-"}
            />
          </div>
        </div>

        {/* Next steps */}
        <div className="space-y-2.5">
          {nextTopic && courseCode && (
            <Link to={`/courses/${courseCode}/study?topic=${nextTopic.id}`} className="block">
              <Button size="lg" fullWidth>
                <span className="truncate min-w-0">Next: {nextTopic.name}</span>
                <ArrowRight size={16} className="shrink-0" />
              </Button>
            </Link>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="secondary" size="lg" onClick={handleRetake}>
              <RotateCcw size={16} />
              Retake
            </Button>
            {topicId && premium && courseCode ? (
              <Link to={`/courses/${courseCode}/study?topic=${topicId}`} className="block">
                <Button variant="secondary" size="lg" fullWidth>
                  <BookOpen size={16} />
                  Notes
                </Button>
              </Link>
            ) : (
              <Button variant="secondary" size="lg" onClick={() => navigate("/dashboard")}>
                Dashboard
              </Button>
            )}
          </div>
        </div>

        {/* Review */}
        <div className="rounded-2xl border border-bg-border bg-bg-secondary">
          <button
            type="button"
            onClick={() => setShowReview((v) => !v)}
            className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left"
            aria-expanded={showReview}
          >
            <div>
              <div className="text-base font-semibold text-text-primary">Review answers</div>
              <div className="text-sm text-text-secondary mt-0.5">
                See the correct options and explanations
              </div>
            </div>
            <ChevronDown
              size={20}
              className={classNames(
                "text-text-muted shrink-0 transition-transform",
                showReview && "rotate-180"
              )}
            />
          </button>

          {showReview && (
            <div className="border-t border-bg-border px-3 sm:px-5 pt-4 pb-5 space-y-4">
              <div className="flex gap-1 p-1 rounded-xl bg-bg-tertiary">
                {(
                  [
                    ["all", `All ${total}`],
                    ["incorrect", `To revise ${wrong + unanswered}`],
                    ["correct", `Correct ${correct}`],
                  ] as [Filter, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={classNames(
                      "flex-1 px-2 py-2 rounded-lg text-sm font-semibold transition min-h-[40px]",
                      filter === key
                        ? "bg-bg-secondary text-text-primary shadow-sm"
                        : "text-text-secondary hover:text-text-primary"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {filtered.length === 0 ? (
                <p className="text-sm text-text-secondary text-center py-6">
                  Nothing here.
                </p>
              ) : (
                filtered.map(({ q, i }) => (
                  <ReviewCard
                    key={q.id}
                    question={q}
                    index={i}
                    selectedIndex={answers[q.id] ?? null}
                  />
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SavedState({ unsent, error }: { unsent: boolean; error?: string }) {
  const [Icon, label, color] = error
    ? [AlertTriangle, "Not saved", "text-brand-danger"]
    : unsent
    ? [CloudOff, "Waiting to send", "text-brand-warning"]
    : [Check, "Saved", "text-brand-success"];
  return (
    <span
      role="status"
      className="mt-9 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-bg-tertiary text-text-secondary text-xs font-semibold shrink-0"
    >
      <Icon size={12} className={color} />
      {label}
    </span>
  );
}

function Stat({
  label,
  value,
  dot,
}: {
  label: string;
  value: number | string;
  dot?: string;
}) {
  return (
    <div className="min-w-0">
      <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-text-muted">
        {dot && <span className={`w-2 h-2 rounded-full ${dot}`} />}
        {label}
      </div>
      <div className="text-lg font-bold text-text-primary mt-1 tabular-nums truncate">
        {value}
      </div>
    </div>
  );
}
