import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { Flag } from "lucide-react";
import { useAttempt, useTopics } from "../../hooks/queries";
import { useStartQuiz } from "../../hooks/useStartQuiz";
import { useQuizStore } from "../../stores/quizStore";
import { chapterName, formatDuration, plural } from "../../lib/utils";
import type { Attempt } from "../../lib/types";
import Button from "../../components/ui/Button";
import ErrorState from "../../components/ui/ErrorState";
import { Loading, PageHeader } from "../../components/ui/Page";
import ReportSheet from "../submissions/ReportSheet";
import AnswerReview from "./components/AnswerReview";
import { modeName } from "./modes";

/** The result of a quiz, right after it and any time later from history. */
export default function AttemptPage() {
  const { id } = useParams<{ id: string }>();
  const { data: attempt, isLoading, isFetching, refetch } = useAttempt(id);
  if (isLoading) return <Loading label="Loading your result" />;
  if (!attempt) return <ErrorState what="this result" onRetry={() => void refetch()} retrying={isFetching} />;
  return <Result key={attempt.id} attempt={attempt} />;
}

function Result({ attempt: a }: { attempt: Attempt }) {
  const state = useLocation().state as { quizId?: string; flagged?: string[] } | null;
  const answersRef = useRef<HTMLDivElement>(null);
  const { startQuiz, starting, quizDialog, quizError } = useStartQuiz();

  // Just handed in, so it must not be offered as unfinished any more.
  useEffect(() => {
    const quiz = useQuizStore.getState();
    if (state?.quizId && quiz.sessionId === state.quizId) quiz.reset();
  }, [state?.quizId]);

  const { data: topics } = useTopics(a.mode === "chapter" ? a.course_id : undefined);
  const next = topics?.[topics.findIndex((t) => t.id === a.topic_id) + 1];

  const missed = a.total_questions - a.correct_count;
  const unanswered = a.questions.filter((q) => q.selected_index === null).length;
  const title = a.topic_name ? chapterName(a.topic_name) : a.course_name;
  const showAnswers = () => answersRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="space-y-5 lg:space-y-0 lg:grid lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-8 lg:items-start">
      <div className="space-y-5 lg:sticky lg:top-24">
        <PageHeader
          back={{ to: `/courses/${a.course_code}`, label: a.course_code }}
          title={title}
          subtitle={`${modeName(a.mode)}, ${new Date(a.created_at).toLocaleString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })}`}
        />

        <section aria-label="Score" className="rounded-xl border border-bg-border bg-bg-secondary p-4">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-base font-semibold text-text-primary">
              {a.correct_count} of {a.total_questions} correct
            </span>
            <span className="text-3xl font-bold text-text-primary tabular-nums">{a.score_percent}%</span>
          </div>
          <div className="h-2 rounded-full bg-bg-tertiary overflow-hidden mt-3" aria-hidden="true">
            <div className="h-full rounded-full bg-brand-primary" style={{ width: `${a.score_percent}%` }} />
          </div>
          <p className="text-sm text-text-secondary mt-3">
            {missed - unanswered} incorrect, {unanswered} not answered
            {a.seconds_taken !== null && <>. Took {formatDuration(a.seconds_taken)}</>}
          </p>
          {a.previous_percent !== null && (
            <p className="text-sm text-text-secondary mt-1">Last time: {a.previous_percent}%</p>
          )}
        </section>

        <div className="space-y-2.5">
          {next && missed === 0 ? (
            <Link to={`/courses/${a.course_code}/study?topic=${next.id}`} className="block">
              <Button fullWidth>Next: {chapterName(next.name)}</Button>
            </Link>
          ) : (
            <Button fullWidth onClick={showAnswers} className="lg:hidden">
              {missed > 0 ? `Review ${plural(missed, "question")} to revise` : "Review answers"}
            </Button>
          )}
          {a.mode !== "revision" && (
            <Button
              variant="secondary"
              fullWidth
              loading={starting}
              onClick={() =>
                startQuiz({
                  courseId: a.course_id,
                  courseCode: a.course_code,
                  courseName: a.course_name,
                  topicId: a.topic_id,
                  topicName: a.topic_name,
                  count: a.total_questions,
                  mode: a.mode ?? "practice",
                })
              }
            >
              Try again with new questions
            </Button>
          )}
          {quizError}
          <div className="flex justify-between text-sm font-medium">
            <Link to="/revise" className="py-2 text-brand-primary hover:underline">
              All attempts
            </Link>
            {next && missed > 0 && (
              <Link to={`/courses/${a.course_code}/study?topic=${next.id}`} className="py-2 text-brand-primary hover:underline">
                Next chapter
              </Link>
            )}
          </div>
          <p className="text-xs text-text-muted">Practice score. Not part of your GPA.</p>
        </div>
      </div>

      <div ref={answersRef} className="scroll-mt-20 space-y-3">
        {!!state?.flagged?.length && <Flagged ids={state.flagged} attempt={a} />}
        <h2 className="text-base font-semibold text-text-primary">Answers</h2>
        <AnswerReview questions={a.questions} />
      </div>
      {quizDialog}
    </div>
  );
}

/** Questions the student marked during the quiz, waiting for the details. */
function Flagged({ ids, attempt }: { ids: string[]; attempt: Attempt }) {
  const [left, setLeft] = useState(ids);
  const [open, setOpen] = useState<string | null>(null);
  const [reported, setReported] = useState(false);
  const numberOf = (id: string) => attempt.questions.findIndex((q) => q.id === id) + 1;
  const list = left.filter((id) => numberOf(id) > 0);
  if (list.length === 0) return null;
  return (
    <section className="rounded-xl border border-bg-border bg-bg-secondary p-4">
      <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
        <Flag size={16} /> You flagged {plural(list.length, "question")}
      </h2>
      <p className="text-sm text-text-secondary mt-1">Tell us what was wrong, so we can fix it.</p>
      <div className="flex flex-wrap gap-2 mt-3">
        {list.map((id) => (
          <Button key={id} size="sm" variant="secondary" onClick={() => setOpen(id)}>
            Question {numberOf(id)}
          </Button>
        ))}
        <Button size="sm" variant="ghost" onClick={() => setLeft([])}>
          Dismiss
        </Button>
      </div>
      {open && (
        <ReportSheet
          questionId={open}
          onClose={() => {
            // Taken off the list only now, so the thank-you message stays up.
            if (reported) setLeft((l) => l.filter((id) => id !== open));
            setReported(false);
            setOpen(null);
          }}
          onReported={() => setReported(true)}
        />
      )}
    </section>
  );
}
