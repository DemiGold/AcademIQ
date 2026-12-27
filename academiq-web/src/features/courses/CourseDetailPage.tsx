import { useState, useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, BookOpen, Loader2, Play, Crown } from "lucide-react";
import { useAuthStore } from "../../stores/authStore";
import { useCourses } from "../../hooks/useCourses";
import { useQuestions } from "../../hooks/useQuestions";
import { useStartQuiz } from "../../hooks/useStartQuiz";
import { classNames, isPremium, shuffle } from "../../lib/utils";
import { MAX_QUIZ_QUESTIONS, quizSize } from "../../lib/quiz";
import Button from "../../components/ui/Button";
import ErrorState from "../../components/ui/ErrorState";

const QUESTION_COUNTS = [
  { label: "10", value: 10 },
  { label: "20", value: 20 },
  { label: "50", value: 50 },
  { label: "All", value: 0 },
];

const optionClass = (active: boolean) =>
  classNames(
    "px-3 py-2.5 rounded-lg border text-sm font-semibold transition min-h-[44px] disabled:opacity-40 disabled:cursor-not-allowed",
    active
      ? "border-brand-primary bg-brand-primary/10 text-brand-primary"
      : "border-bg-border bg-bg-secondary text-text-secondary hover:border-brand-primary/40"
  );

export default function CourseDetailPage() {
  const { code } = useParams<{ code: string }>();
  const profile = useAuthStore((s) => s.profile);
  const { startQuiz, startQuizDialog } = useStartQuiz();

  const {
    data: courses,
    isLoading: loadingCourses,
    isFetching: fetchingCourses,
    refetch: refetchCourses,
  } = useCourses();
  const course = useMemo(
    () => courses?.find((c) => c.code === code),
    [courses, code]
  );

  const [topicId, setTopicId] = useState<string>("");
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [timerMode, setTimerMode] = useState<"auto" | "custom">("auto");
  const [customMinutes, setCustomMinutes] = useState<number>(10);

  // Full set (for the topic list) and the current selection.
  const { data: allQuestions } = useQuestions(course, null);
  const {
    data: questions,
    isLoading: loadingQuestions,
    isFetching: fetchingQuestions,
    isError: questionsFailed,
    refetch: refetchQuestions,
  } = useQuestions(
    course,
    topicId || null
  );

  const premium = isPremium(profile);

  const topics = useMemo(() => {
    if (!allQuestions) return [];
    const map = new Map<string, string>();
    for (const q of allQuestions) {
      if (q.topic_id && q.topic_name && !map.has(q.topic_id)) {
        map.set(q.topic_id, q.topic_name);
      }
    }
    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [allQuestions]);

  const availableCount = questions?.length ?? 0;
  const effectiveCount = quizSize(questionCount, availableCount);

  const autoMinutes = effectiveCount;
  const durationMinutes =
    timerMode === "auto" ? autoMinutes : Math.max(1, customMinutes);

  const lockedCount = premium
    ? 0
    : Math.max(0, (course?.total_questions ?? 0) - (course?.available_questions ?? 0));

  const handleStart = () => {
    if (!course || !questions || questions.length === 0) return;

    const selected = shuffle(questions).slice(0, effectiveCount);
    const duration = Math.max(60, durationMinutes * 60);
    const topicName = topicId ? topics.find((t) => t.id === topicId)?.name ?? null : null;

    startQuiz({
      courseId: course.id,
      courseCode: course.code,
      courseName: course.name,
      topicId: topicId || null,
      topicName,
      questions: selected,
      durationSeconds: duration,
    });
  };

  if (loadingCourses) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 size={24} className="animate-spin text-text-muted" />
      </div>
    );
  }

  if (!courses) {
    return (
      <ErrorState
        what="this course"
        onRetry={() => void refetchCourses()}
        retrying={fetchingCourses}
      />
    );
  }

  if (!course) {
    return (
      <div className="max-w-md mx-auto text-center py-12">
        <h2 className="text-lg font-bold text-text-primary mb-2">
          Course not found
        </h2>
        <p className="text-sm text-text-secondary mb-6">
          "{code}" doesn't exist or isn't available for your faculty.
        </p>
        <Link to="/dashboard">
          <Button variant="secondary" size="lg">
            <ArrowLeft size={16} /> Back to dashboard
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      <Link
        to="/courses"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-text-primary transition"
      >
        <ArrowLeft size={16} /> Courses
      </Link>

      {/* Course header */}
      <div className="rounded-2xl border border-bg-border bg-bg-secondary p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-xl bg-brand-primary/10 flex items-center justify-center shrink-0">
            <BookOpen size={22} className="text-brand-primary" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-text-primary">
              {course.code}
            </h1>
            <p className="text-sm text-text-secondary mt-0.5">{course.name}</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 pt-4 mt-4 border-t border-bg-border">
          <HeaderStat label="Questions" value={allQuestions ? allQuestions.length : "…"} />
          <HeaderStat label="Topics" value={allQuestions ? topics.length : "…"} />
          <HeaderStat
            label={premium ? "Access" : "Locked"}
            value={premium ? "Full" : lockedCount}
          />
        </div>
      </div>

      {/* Study Mode / upgrade (one card, not two) */}
      {premium ? (
        <Link
          to={`/courses/${course.code}/study`}
          className="group flex items-center gap-4 rounded-2xl border border-bg-border bg-gradient-to-br from-brand-primary/10 via-bg-secondary to-bg-secondary p-4 sm:p-5 hover:border-brand-primary/40 transition"
        >
          <div className="w-11 h-11 rounded-xl bg-brand-primary/15 flex items-center justify-center shrink-0">
            <BookOpen size={20} className="text-brand-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-base font-semibold text-text-primary">Study Mode</h3>
            <p className="text-sm text-text-secondary mt-0.5">
              Read chapter notes, then quiz yourself on each one.
            </p>
          </div>
          <ArrowRight
            size={18}
            className="text-text-muted group-hover:text-brand-primary group-hover:translate-x-0.5 transition shrink-0"
          />
        </Link>
      ) : (
        <Link
          to="/dashboard"
          className="group flex items-center gap-4 rounded-2xl border border-bg-border bg-bg-secondary p-4 sm:p-5 hover:border-brand-primary/40 transition"
        >
          <div className="w-11 h-11 rounded-xl bg-brand-warning/10 flex items-center justify-center shrink-0">
            <Crown size={20} className="text-brand-warning" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-base font-semibold text-text-primary">
              {lockedCount > 0 ? `Unlock ${lockedCount} more questions` : "Go premium"}
            </h3>
            <p className="text-sm text-text-secondary mt-0.5">
              Plus Study Mode with chapter notes for every course.
            </p>
          </div>
          <ArrowRight
            size={18}
            className="text-text-muted group-hover:text-brand-primary transition shrink-0"
          />
        </Link>
      )}

      {/* Configure */}
      <div className="rounded-2xl border border-bg-border bg-bg-secondary p-5 sm:p-6 space-y-6">
        <h2 className="text-lg font-bold text-text-primary">Practice quiz</h2>

        <div>
          <label className="block text-sm font-semibold text-text-primary mb-2.5">
            Topic
          </label>
          <div className="flex flex-wrap gap-2">
            {[{ id: "", name: "All topics" }, ...topics].map((t) => {
              const isActive = topicId === t.id;
              return (
                <button
                  key={t.id || "all"}
                  type="button"
                  onClick={() => setTopicId(t.id)}
                  className={classNames(
                    "max-w-full px-3.5 py-2 rounded-full text-sm font-medium transition border text-left",
                    isActive
                      ? "bg-brand-primary border-brand-primary text-white"
                      : "bg-bg-secondary border-bg-border text-text-secondary hover:border-brand-primary/50 hover:text-text-primary"
                  )}
                >
                  <span className="line-clamp-2">{t.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-text-primary mb-2.5">
            Number of questions
          </label>
          <div className="grid grid-cols-4 gap-2">
            {QUESTION_COUNTS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setQuestionCount(opt.value)}
                disabled={availableCount > 0 && opt.value > availableCount}
                className={optionClass(questionCount === opt.value)}
              >
                {opt.value === 0 && availableCount > MAX_QUIZ_QUESTIONS
                  ? `Max ${MAX_QUIZ_QUESTIONS}`
                  : opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-text-primary mb-2.5">
            Time limit
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTimerMode("auto")}
              className={optionClass(timerMode === "auto")}
            >
              Auto · {autoMinutes} min
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerMode("custom");
                if (customMinutes < 1) setCustomMinutes(autoMinutes || 10);
              }}
              className={optionClass(timerMode === "custom")}
            >
              Custom
            </button>
          </div>
          {timerMode === "custom" && (
            <div className="mt-2.5 flex items-center gap-2">
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={180}
                value={customMinutes}
                onChange={(e) =>
                  setCustomMinutes(
                    Math.max(1, Math.min(180, parseInt(e.target.value) || 1))
                  )
                }
                className="w-24 px-3 py-2.5 rounded-lg border border-bg-border bg-bg-secondary text-text-primary text-base font-semibold focus:outline-none focus:ring-2 focus:border-brand-primary focus:ring-brand-primary/20"
              />
              <span className="text-sm text-text-secondary">minutes</span>
            </div>
          )}
          <p className="text-sm text-text-muted mt-2">
            Auto gives you 1 minute per question.
          </p>
        </div>

        {/* Pinned to the bottom on phones so Start is always in reach */}
        <div className="sticky bottom-[calc(72px_+_env(safe-area-inset-bottom,0px))] md:static -mx-5 sm:-mx-6 px-5 sm:px-6 py-3 md:py-0 bg-bg-secondary/95 backdrop-blur-md md:bg-transparent border-t border-bg-border md:border-0 rounded-b-2xl">
          {questionsFailed && !questions && (
            <p role="alert" className="text-sm text-brand-danger mb-2.5">
              We couldn't load the questions. Check your connection and try again.
            </p>
          )}
          <Button
            size="lg"
            fullWidth
            onClick={questionsFailed && !questions ? () => void refetchQuestions() : handleStart}
            disabled={loadingQuestions || (availableCount === 0 && !questionsFailed)}
            loading={loadingQuestions || (fetchingQuestions && !questions)}
          >
            {questions && <Play size={16} />}
            {questionsFailed && !questions
              ? "Try again"
              : availableCount === 0 && !loadingQuestions
              ? "No questions available"
              : `Start · ${effectiveCount} questions · ${durationMinutes} min`}
          </Button>
        </div>
      </div>
      {startQuizDialog}
    </div>
  );
}

function HeaderStat({ label, value }: { label: string; value: number | string }) {
  return (
    <div>
      <div className="text-xs font-semibold text-text-muted">{label}</div>
      <div className="text-lg font-bold text-text-primary mt-0.5 tabular-nums">{value}</div>
    </div>
  );
}
