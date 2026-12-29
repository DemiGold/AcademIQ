import { useState, useEffect, useRef } from "react";
import { useParams, Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Crown,
  FileQuestion,
  Play,
  X,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { mine, useCourse, useNotes, useTopics } from "../../hooks/queries";
import { useStartQuiz } from "../../hooks/useStartQuiz";
import { markTopicsRead } from "../../services/api";
import { useAuthStore } from "../../stores/authStore";
import { chapterName, classNames, isPremium } from "../../lib/utils";
import type { Topic } from "../../lib/types";
import Button from "../../components/ui/Button";
import ErrorState from "../../components/ui/ErrorState";
import { Loading } from "../../components/ui/Page";
import MarkdownNotes from "../../components/ui/MarkdownNotes";

// Version 1 kept "read" marks only in the browser.
const OLD_READ_KEY = "academiq-read-chapters";

/** Where to pick up: the last chapter opened, or the first one. */
function resumeAt(topics: Topic[] | undefined): Topic | undefined {
  const opened = topics?.filter((t) => t.last_opened_at) ?? [];
  return opened.sort((a, b) => b.last_opened_at!.localeCompare(a.last_opened_at!))[0] ?? topics?.[0];
}

export default function StudyPage() {
  const { code } = useParams<{ code: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { startQuiz, starting, quizDialog, quizError } = useStartQuiz();
  const queryClient = useQueryClient();
  const premium = isPremium(useAuthStore((s) => s.profile));

  const { course, data: courses, isLoading: loadingCourses, isFetching: fetchingCourses, refetch: refetchCourses } = useCourse(code);
  const { data: topics, isLoading: loadingTopics, isFetching: fetchingTopics, refetch: refetchTopics } = useTopics(course?.id);

  // Shown at once, before the server confirms.
  const [justRead, setJustRead] = useState<Set<string>>(() => new Set());
  const isRead = (t: Topic) => !!t.read_at || justRead.has(t.id);
  const [sheetOpen, setSheetOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  // The selected chapter lives in the URL (?topic=) so results can link back.
  const paramTopic = searchParams.get("topic");
  const selectedTopicId =
    topics?.find((t) => t.id === paramTopic)?.id ?? resumeAt(topics)?.id ?? "";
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

  const notes = useNotes(selectedTopic?.id, premium && !!selectedTopic?.words);

  // Bring over chapters read in version 1, once.
  useEffect(() => {
    if (!topics?.length) return;
    try {
      const old = JSON.parse(localStorage.getItem(OLD_READ_KEY) ?? "[]") as string[];
      const here = old.filter((id) => topics.some((t) => t.id === id && !t.read_at));
      if (here.length === 0) return;
      void markTopicsRead(here).then(() => {
        const rest = old.filter((id) => !here.includes(id));
        if (rest.length) localStorage.setItem(OLD_READ_KEY, JSON.stringify(rest));
        else localStorage.removeItem(OLD_READ_KEY);
        void queryClient.invalidateQueries({ queryKey: mine("topics") });
      });
    } catch {
      // Unreadable old marks are simply left behind.
    }
  }, [topics, queryClient]);

  // Mark a chapter as read once the reader reaches its end.
  const readId = notes.data && selectedTopic && !isRead(selectedTopic) ? selectedTopic.id : null;
  useEffect(() => {
    const el = endRef.current;
    if (!el || !readId) return;
    const obs = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      obs.disconnect();
      markTopicsRead([readId]).then(
        () => {
          setJustRead((prev) => new Set(prev).add(readId));
          void queryClient.invalidateQueries({ queryKey: mine("courses") });
        },
        () => {
          // Offline: it is marked the next time the end is reached.
        }
      );
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [readId, queryClient]);

  const quizCount = Math.min(10, selectedTopic?.available_questions ?? 0);
  const handleStartQuiz = () => {
    if (!course || !selectedTopic) return;
    startQuiz({
      courseId: course.id,
      courseCode: course.code,
      courseName: course.name,
      topicId: selectedTopic.id,
      topicName: selectedTopic.name,
      count: 10,
      mode: "chapter",
    });
  };

  if (loadingCourses || loadingTopics) {
    return <Loading label="Loading chapters" />;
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
        <div className="rounded-2xl border border-bg-border bg-bg-secondary p-6 sm:p-8 text-center">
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
          <Link to="/profile">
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

  const total = topics.length;
  const readCount = topics.filter(isRead).length;
  const minutes = selectedTopic?.words ? Math.max(1, Math.round(selectedTopic.words / 200)) : 0;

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
                  {chapterName(selectedTopic?.name ?? "")}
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
                  isRead={isRead}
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
                    {chapterName(selectedTopic?.name ?? "")}
                  </h2>
                  <div className="flex items-center gap-3 mt-3 text-sm text-text-muted">
                    {minutes > 0 && <span>{minutes} min read</span>}
                    {minutes > 0 && quizCount > 0 && <span>·</span>}
                    {quizCount > 0 && (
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

                  {!selectedTopic?.words ? (
                    <div className="rounded-xl bg-bg-tertiary p-6 text-center">
                      <p className="text-base text-text-secondary">
                        Notes for this chapter are coming soon. You can still take the quiz.
                      </p>
                    </div>
                  ) : notes.data ? (
                    <MarkdownNotes content={notes.data} />
                  ) : notes.isError ? (
                    <ErrorState what="these notes" onRetry={() => void notes.refetch()} retrying={notes.isFetching} />
                  ) : (
                    <Loading label="Loading notes" />
                  )}

                  <div ref={endRef} />

                  {/* End of chapter */}
                  <div className="mt-10 rounded-2xl bg-bg-tertiary p-5 sm:p-6 text-center">
                    <div className="text-base font-semibold text-text-primary">
                      Finished reading?
                    </div>
                    <p className="text-sm text-text-secondary mt-1 mb-4">
                      Test yourself on this chapter.
                    </p>
                    <Button
                      size="lg"
                      onClick={handleStartQuiz}
                      loading={starting}
                      disabled={starting || quizCount === 0}
                      className="w-full sm:w-auto sm:min-w-[240px]"
                    >
                      {!starting && <Play size={18} />}
                      {quizCount > 0 ? `Take quiz, ${quizCount} questions` : "No questions yet"}
                    </Button>
                    <div className="mt-3 empty:hidden">{quizError}</div>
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

      {quizDialog}

      {/* Mobile chapter sheet */}
      {sheetOpen && topics && (
        <div
          className="fixed inset-0 !m-0 z-50 bg-black/50 backdrop-blur-sm flex items-end"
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
                isRead={isRead}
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
  isRead,
  onSelect,
}: {
  topics: Topic[];
  selectedId: string;
  isRead: (topic: Topic) => boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="space-y-1">
      {topics.map((t, i) => {
        const active = t.id === selectedId;
        const read = isRead(t);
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
              <span className="block text-sm font-semibold line-clamp-2">{chapterName(t.name)}</span>
              {t.words === 0 && (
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
        {chapterName(topic.name)}
      </span>
    </button>
  );
}
