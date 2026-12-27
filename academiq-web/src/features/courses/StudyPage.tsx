import { useState, useMemo, useEffect, useRef } from "react";
import { useParams, Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Crown,
  FileQuestion,
  Loader2,
  Play,
  X,
} from "lucide-react";
import { useCourses } from "../../hooks/useCourses";
import { useQuestions } from "../../hooks/useQuestions";
import { fetchTopics } from "../../services/topicService";
import { useStartQuiz } from "../../hooks/useStartQuiz";
import { useAuthStore } from "../../stores/authStore";
import { classNames, isPremium, shuffle } from "../../lib/utils";
import type { Topic } from "../../lib/types";
import Button from "../../components/ui/Button";
import ErrorState from "../../components/ui/ErrorState";
import MarkdownNotes from "../../components/ui/MarkdownNotes";

const READ_KEY = "academiq-read-chapters";

function loadRead(): Set<string> {
  try {
    const raw = localStorage.getItem(READ_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function saveRead(set: Set<string>) {
  try {
    localStorage.setItem(READ_KEY, JSON.stringify([...set]));
  } catch {
    // storage unavailable: progress just isn't remembered
  }
}

function readingMinutes(text: string | null): number {
  if (!text) return 0;
  return Math.max(1, Math.round(text.split(/\s+/).length / 200));
}

export default function StudyPage() {
  const { code } = useParams<{ code: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { startQuiz, startQuizDialog } = useStartQuiz();

  const profile = useAuthStore((s) => s.profile);
  const premium = isPremium(profile);

  const {
    data: courses,
    isLoading: loadingCourses,
    isFetching: fetchingCourses,
    refetch: refetchCourses,
  } = useCourses();
  const course = useMemo(() => courses?.find((c) => c.code === code), [courses, code]);

  const {
    data: topics,
    isLoading: loadingTopics,
    isFetching: fetchingTopics,
    refetch: refetchTopics,
  } = useQuery({
    queryKey: ["topics", course?.id],
    queryFn: () => fetchTopics(course!.id),
    enabled: !!course?.id,
  });

  const [readSet, setReadSet] = useState<Set<string>>(() => loadRead());
  const [sheetOpen, setSheetOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  // The selected chapter lives in the URL (?topic=) so results can link back.
  const paramTopic = searchParams.get("topic");
  const selectedTopicId =
    topics?.find((t) => t.id === paramTopic)?.id ?? topics?.[0]?.id ?? "";
  const selectedIndex = topics?.findIndex((t) => t.id === selectedTopicId) ?? -1;
  const selectedTopic = selectedIndex >= 0 ? topics![selectedIndex] : undefined;
  const prevTopic = selectedIndex > 0 ? topics![selectedIndex - 1] : null;
  const nextTopic =
    topics && selectedIndex >= 0 && selectedIndex < topics.length - 1
      ? topics[selectedIndex + 1]
      : null;

  const selectTopic = (id: string) => {
    setSearchParams({ topic: id }, { replace: true });
    setSheetOpen(false);
  };

  // New chapter → start reading from the top.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [selectedTopicId]);

  // Mark a chapter as read once the reader reaches its end.
  useEffect(() => {
    const el = endRef.current;
    if (!el || !selectedTopic?.summary) return;
    const id = selectedTopic.id;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setReadSet((prev) => {
            if (prev.has(id)) return prev;
            const next = new Set(prev);
            next.add(id);
            saveRead(next);
            return next;
          });
        }
      },
      { threshold: 0 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [selectedTopic]);

  const {
    data: questions,
    isLoading: loadingQuestions,
    isError: questionsFailed,
    refetch: refetchQuestions,
  } = useQuestions(
    course,
    selectedTopicId || null
  );
  const availableQuestions = questions?.length ?? 0;
  const quizCount = Math.min(10, availableQuestions);

  const handleStartQuiz = () => {
    if (!course || !questions || questions.length === 0 || !selectedTopic) return;
    const selected = shuffle(questions).slice(0, quizCount);
    startQuiz({
      courseId: course.id,
      courseCode: course.code,
      courseName: course.name,
      topicId: selectedTopic.id,
      topicName: selectedTopic.name,
      questions: selected,
      durationSeconds: Math.max(60, selected.length * 60),
    });
  };

  if (loadingCourses || loadingTopics) {
    return (
      <div className="flex items-center justify-center py-20">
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
      <div className="text-center py-12">
        <h2 className="text-lg font-bold text-text-primary mb-4">Course not found</h2>
        <Link to="/courses">
          <Button variant="secondary">Back to courses</Button>
        </Link>
      </div>
    );
  }

  // PREMIUM GATE
  if (!premium) {
    return (
      <div className="max-w-md mx-auto py-10">
        <Link
          to={`/courses/${course.code}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-text-primary transition mb-6"
        >
          <ArrowLeft size={16} /> {course.code}
        </Link>
        <div className="rounded-2xl border border-bg-border bg-gradient-to-br from-brand-primary/10 via-bg-secondary to-bg-secondary p-6 sm:p-8 text-center">
          <div className="w-14 h-14 rounded-2xl bg-brand-primary/10 flex items-center justify-center mx-auto mb-4">
            <Crown size={26} className="text-brand-primary" />
          </div>
          <h2 className="text-xl font-bold text-text-primary mb-2">Study Mode is premium</h2>
          <p className="text-base text-text-secondary leading-relaxed mb-6">
            Read clear chapter summaries for {course.code}, then take a short quiz on
            each chapter to lock it in.
          </p>
          <ul className="text-left text-sm text-text-body space-y-2.5 mb-6 max-w-xs mx-auto">
            {[
              "Chapter-by-chapter notes with formulas",
              "10-question quiz after every chapter",
              "Every question in every course unlocked",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <Check size={16} className="text-brand-success shrink-0 mt-0.5" />
                {item}
              </li>
            ))}
          </ul>
          <Link to="/dashboard">
            <Button size="lg" fullWidth>
              Unlock premium
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  if (!topics) {
    return (
      <ErrorState
        what="the notes for this course"
        onRetry={() => void refetchTopics()}
        retrying={fetchingTopics}
      />
    );
  }

  const noQuestions = questionsFailed && !questions;
  const total = topics.length;
  const readCount = topics.filter((t) => readSet.has(t.id)).length;
  const minutes = readingMinutes(selectedTopic?.summary ?? null);

  return (
    <div>
      {/* Header */}
      <div className="mb-5">
        <Link
          to={`/courses/${course.code}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-text-primary transition mb-3"
        >
          <ArrowLeft size={16} /> {course.code}
        </Link>
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-text-primary">Study Mode</h1>
            <p className="text-sm text-text-secondary mt-1 truncate">{course.name}</p>
          </div>
          {total > 0 && (
            <div className="text-right shrink-0">
              <div className="text-sm font-semibold text-text-primary tabular-nums">
                {readCount}/{total}
              </div>
              <div className="text-xs text-text-muted">chapters read</div>
            </div>
          )}
        </div>
        {total > 0 && (
          <div className="h-1.5 rounded-full bg-bg-tertiary overflow-hidden mt-3">
            <div
              className="h-full bg-brand-primary transition-all duration-500"
              style={{ width: `${(readCount / total) * 100}%` }}
            />
          </div>
        )}
      </div>

      {total === 0 ? (
        <div className="rounded-2xl border border-dashed border-bg-border bg-bg-secondary p-10 text-center">
          <BookOpen size={24} className="text-text-muted mx-auto mb-3" />
          <p className="text-base text-text-secondary">
            No chapters have been added to this course yet.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile chapter bar */}
          <div
            className="lg:hidden sticky z-20 -mx-4 sm:-mx-6 px-4 sm:px-6 py-2.5 bg-bg-primary/95 backdrop-blur-md border-b border-bg-border top-[calc(56px_+_env(safe-area-inset-top,0px))] sm:top-[calc(64px_+_env(safe-area-inset-top,0px))]"
          >
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl border border-bg-border bg-bg-secondary text-left"
            >
              <span className="shrink-0 w-7 h-7 rounded-full bg-brand-primary/10 text-brand-primary text-sm font-bold flex items-center justify-center tabular-nums">
                {selectedIndex + 1}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-xs text-text-muted">
                  Chapter {selectedIndex + 1} of {total}
                </span>
                <span className="block text-sm font-semibold text-text-primary truncate">
                  {selectedTopic?.name}
                </span>
              </span>
              <ChevronDown size={18} className="text-text-muted shrink-0" />
            </button>
          </div>

          <div className="lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-8 mt-4 lg:mt-0">
            {/* Desktop chapter list */}
            <aside className="hidden lg:block">
              <div className="sticky top-24">
                <h2 className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">
                  Chapters
                </h2>
                <ChapterList
                  topics={topics!}
                  selectedId={selectedTopicId}
                  readSet={readSet}
                  onSelect={selectTopic}
                />
              </div>
            </aside>

            {/* Reading column */}
            <article className="min-w-0">
              <div className="-mx-4 sm:mx-0 bg-bg-secondary sm:rounded-2xl border-y sm:border border-bg-border px-5 sm:px-10 py-7 sm:py-10">
                <div className="max-w-[680px] mx-auto">
                  <div className="text-sm font-semibold text-brand-primary mb-2">
                    Chapter {selectedIndex + 1}
                  </div>
                  <h2 className="text-2xl sm:text-[30px] sm:leading-[38px] font-bold text-text-primary tracking-tight">
                    {selectedTopic?.name}
                  </h2>
                  <div className="flex items-center gap-3 mt-3 text-sm text-text-muted">
                    {minutes > 0 && <span>{minutes} min read</span>}
                    {minutes > 0 && availableQuestions > 0 && <span>·</span>}
                    {availableQuestions > 0 && (
                      <button
                        type="button"
                        onClick={handleStartQuiz}
                        className="inline-flex items-center gap-1 font-semibold text-brand-primary hover:underline"
                      >
                        <FileQuestion size={14} /> Skip to quiz
                      </button>
                    )}
                  </div>

                  <hr className="my-7 border-bg-border" />

                  {selectedTopic?.summary ? (
                    <MarkdownNotes content={selectedTopic.summary} />
                  ) : (
                    <div className="rounded-xl bg-bg-tertiary p-6 text-center">
                      <p className="text-base text-text-secondary">
                        Notes for this chapter are coming soon. You can still take the quiz.
                      </p>
                    </div>
                  )}

                  <div ref={endRef} />

                  {/* End of chapter */}
                  <div className="mt-10 rounded-2xl bg-bg-tertiary p-5 sm:p-6 text-center">
                    <div className="text-base font-semibold text-text-primary">
                      Finished reading?
                    </div>
                    <p className="text-sm text-text-secondary mt-1 mb-4">
                      Test yourself on {selectedTopic?.name}.
                    </p>
                    <Button
                      size="lg"
                      onClick={noQuestions ? () => void refetchQuestions() : handleStartQuiz}
                      disabled={loadingQuestions || (availableQuestions === 0 && !noQuestions)}
                      className="w-full sm:w-auto sm:min-w-[240px]"
                    >
                      {loadingQuestions ? (
                        <Loader2 size={18} className="animate-spin" />
                      ) : (
                        <Play size={18} />
                      )}
                      {availableQuestions > 0
                        ? `Take quiz · ${quizCount} questions`
                        : noQuestions
                        ? "Couldn't load the quiz. Try again"
                        : loadingQuestions
                        ? "Loading quiz"
                        : "No questions yet"}
                    </Button>
                  </div>
                </div>
              </div>

              {/* Prev / next chapter */}
              <div className="grid grid-cols-2 gap-3 mt-4">
                {prevTopic ? (
                  <ChapterLink
                    direction="prev"
                    topic={prevTopic}
                    onClick={() => selectTopic(prevTopic.id)}
                  />
                ) : (
                  <div />
                )}
                {nextTopic && (
                  <ChapterLink
                    direction="next"
                    topic={nextTopic}
                    onClick={() => selectTopic(nextTopic.id)}
                  />
                )}
              </div>
            </article>
          </div>
        </>
      )}

      {startQuizDialog}

      {/* Mobile chapter sheet */}
      {sheetOpen && topics && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end"
          onClick={() => setSheetOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Chapters"
            className="animate-sheet-up w-full bg-bg-secondary rounded-t-3xl border-t border-bg-border max-h-[80dvh] flex flex-col"
            style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 pt-5 pb-3">
              <div>
                <h3 className="text-lg font-bold text-text-primary">Chapters</h3>
                <p className="text-sm text-text-secondary">
                  {readCount} of {total} read
                </p>
              </div>
              <button
                onClick={() => setSheetOpen(false)}
                className="w-10 h-10 rounded-lg hover:bg-bg-tertiary text-text-muted flex items-center justify-center"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>
            <div className="overflow-y-auto px-4 pb-2">
              <ChapterList
                topics={topics}
                selectedId={selectedTopicId}
                readSet={readSet}
                onSelect={selectTopic}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ChapterList({
  topics,
  selectedId,
  readSet,
  onSelect,
}: {
  topics: Topic[];
  selectedId: string;
  readSet: Set<string>;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="space-y-1">
      {topics.map((t, i) => {
        const active = t.id === selectedId;
        const read = readSet.has(t.id);
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onSelect(t.id)}
            aria-current={active ? "true" : undefined}
            className={classNames(
              "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition min-h-[48px]",
              active
                ? "bg-brand-primary/10 text-brand-primary"
                : "text-text-secondary hover:bg-bg-tertiary hover:text-text-primary"
            )}
          >
            <span
              className={classNames(
                "shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold tabular-nums",
                active
                  ? "bg-brand-primary text-white"
                  : read
                  ? "bg-brand-success/15 text-brand-success"
                  : "bg-bg-tertiary text-text-muted"
              )}
            >
              {read && !active ? <Check size={14} /> : i + 1}
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold line-clamp-2">{t.name}</span>
              {!t.summary && (
                <span className="block text-xs text-text-muted mt-0.5">Notes coming soon</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function ChapterLink({
  direction,
  topic,
  onClick,
}: {
  direction: "prev" | "next";
  topic: Topic;
  onClick: () => void;
}) {
  const next = direction === "next";
  return (
    <button
      type="button"
      onClick={onClick}
      className={classNames(
        "rounded-xl border border-bg-border bg-bg-secondary px-4 py-3 hover:border-brand-primary/40 transition min-w-0",
        next ? "text-right col-start-2" : "text-left"
      )}
    >
      <span
        className={classNames(
          "flex items-center gap-1 text-xs font-semibold text-text-muted",
          next && "justify-end"
        )}
      >
        {!next && <ArrowLeft size={14} />}
        {next ? "Next chapter" : "Previous"}
        {next && <ArrowRight size={14} />}
      </span>
      <span className="block text-sm font-semibold text-text-primary mt-1 truncate">
        {topic.name}
      </span>
    </button>
  );
}
