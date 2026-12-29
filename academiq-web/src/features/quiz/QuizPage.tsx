import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useNavigate, Navigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, Send, LayoutGrid, X } from "lucide-react";
import { useQuizStore } from "../../stores/quizStore";
import { useOutboxStore } from "../../stores/outboxStore";
import { useAuthStore } from "../../stores/authStore";
import { sendQuiz } from "../../services/quizSync";
import type { PendingQuiz } from "../../lib/quizStorage";
import { classNames } from "../../lib/utils";
import type { QuizQuestion } from "../../lib/types";
import Button from "../../components/ui/Button";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import QuizTopBar from "./components/QuizTopBar";
import QuestionBlock from "./components/QuestionBlock";

export default function QuizPage() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();

  const sessionId = useQuizStore((s) => s.sessionId);
  const courseId = useQuizStore((s) => s.courseId);
  const courseCode = useQuizStore((s) => s.courseCode);
  const questions = useQuizStore((s) => s.questions);
  const currentIndex = useQuizStore((s) => s.currentIndex);
  const answers = useQuizStore((s) => s.answers);
  const flagged = useQuizStore((s) => s.flagged);
  const timeLeft = useQuizStore((s) => s.timeLeft);

  const selectAnswer = useQuizStore((s) => s.selectAnswer);
  const setIndex = useQuizStore((s) => s.setIndex);
  const toggleFlag = useQuizStore((s) => s.toggleFlag);
  const tick = useQuizStore((s) => s.tick);
  const reset = useQuizStore((s) => s.reset);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exitConfirm, setExitConfirm] = useState(false);
  const [submitConfirm, setSubmitConfirm] = useState(false);
  const [gridOpen, setGridOpen] = useState(false);

  const autoSubmitRef = useRef(false);
  const initialTickDone = useRef(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!sessionId) return;
    tick();
    initialTickDone.current = true;
    const interval = setInterval(() => tick(), 1000);
    return () => clearInterval(interval);
  }, [sessionId, tick]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [currentIndex]);

  const doSubmit = useCallback(async () => {
    const quiz = useQuizStore.getState();
    const userId = useAuthStore.getState().user?.id;
    if (!userId || !sessionId || !courseId || !courseCode || !questions) return;
    if (submittingRef.current) return;

    submittingRef.current = true;
    setSubmitting(true);
    setError(null);

    const item: PendingQuiz = {
      id: sessionId,
      userId,
      courseId,
      courseCode,
      title: quiz.topicName ?? quiz.courseName ?? courseCode,
      // A quiz started before version 2 is sent the way version 1 did.
      answers: quiz.mode
        ? answers
        : questions.map((q) => ({ question_id: q.id, selected_index: answers[q.id] ?? null })),
      secondsTaken: Math.max(0, (quiz.durationSeconds ?? 0) - quiz.timeLeft),
      flagged: quiz.flagged,
      savedAt: Date.now(),
    };

    // Saved on the phone before sending, so closing the app now loses nothing.
    const outbox = useOutboxStore.getState();
    const savedHere = outbox.add(item);
    const result = await sendQuiz(item);

    if (result.status === "rejected" || (result.status === "waiting" && !savedHere)) {
      // Keep the quiz open: the answers are still here.
      outbox.remove(item.id);
      setError(
        result.status === "rejected"
          ? result.message
          : "No connection, and this phone couldn't save your answers. Keep this page open and try again."
      );
      submittingRef.current = false;
      setSubmitting(false);
      autoSubmitRef.current = false;
      return;
    }

    if (result.status === "sent") {
      navigate(`/attempts/${result.attemptId}`, {
        replace: true,
        state: { quizId: sessionId, flagged: quiz.flagged },
      });
    } else {
      navigate(`/quiz/waiting/${sessionId}`, { replace: true });
    }
  }, [sessionId, courseId, courseCode, questions, answers, navigate]);

  useEffect(() => {
    if (!initialTickDone.current) return;
    if (timeLeft > 0 || autoSubmitRef.current) return;
    autoSubmitRef.current = true;
    void doSubmit();
  }, [timeLeft, doSubmit]);

  if (!sessionId || !questions || !courseId || !courseCode) {
    return <Navigate to={`/courses/${code}`} replace />;
  }

  const currentQuestion = questions[currentIndex];
  const answeredCount = Object.keys(answers).length;
  const unansweredCount = questions.length - answeredCount;

  const confirmExit = () => {
    reset();
    navigate(`/courses/${code}`, { replace: true });
  };

  const handleExit = () => {
    if (Object.keys(answers).length > 0) {
      setExitConfirm(true);
    } else {
      confirmExit();
    }
  };

  const handleNext = () => {
    if (currentIndex < questions.length - 1) setIndex(currentIndex + 1);
  };

  const handlePrev = () => {
    if (currentIndex > 0) setIndex(currentIndex - 1);
  };

  const handleManualSubmit = () => {
    if (unansweredCount > 0) {
      setSubmitConfirm(true);
    } else {
      void doSubmit();
    }
  };

  const handleConfirmSubmit = () => {
    setSubmitConfirm(false);
    void doSubmit();
  };

  return (
    <div className="min-h-screen min-h-[100dvh] flex flex-col bg-bg-primary">
      <QuizTopBar
        courseCode={courseCode}
        answered={answeredCount}
        total={questions.length}
        timeLeft={timeLeft}
        onExit={handleExit}
        onSubmit={handleManualSubmit}
        submitting={submitting}
      />

      <main className="flex-1 flex flex-col w-full max-w-3xl mx-auto px-4 sm:px-6 pt-4 pb-5 sm:pb-8">
        <QuickNav
          questions={questions}
          currentIndex={currentIndex}
          answers={answers}
          onJump={setIndex}
          onOpenGrid={() => setGridOpen(true)}
        />

        <QuestionBlock
          question={currentQuestion}
          index={currentIndex}
          total={questions.length}
          selectedIndex={answers[currentQuestion.id]}
          onSelect={(i) => selectAnswer(currentQuestion.id, i)}
          flagged={flagged.includes(currentQuestion.id)}
          onFlag={() => toggleFlag(currentQuestion.id)}
        />

        {error && (
          <div className="mt-4 rounded-lg border border-brand-danger/30 bg-brand-danger/10 px-4 py-3 text-sm text-brand-danger">
            Failed to submit: {error}
          </div>
        )}
      </main>

      <div className="sticky bottom-0 z-20 border-t border-bg-border bg-bg-secondary/95 backdrop-blur-md pb-safe">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-2.5">
          <Button
            variant="secondary"
            onClick={handlePrev}
            disabled={currentIndex === 0}
            className="flex-1"
          >
            <ChevronLeft size={16} />
            Previous
          </Button>

          {currentIndex < questions.length - 1 ? (
            <Button onClick={handleNext} className="flex-1">
              Next
              <ChevronRight size={16} />
            </Button>
          ) : (
            <Button
              onClick={handleManualSubmit}
              disabled={submitting}
              className="flex-1"
            >
              <Send size={16} />
              Submit
            </Button>
          )}
        </div>
      </div>

      <QuestionGridSheet
        open={gridOpen}
        questions={questions}
        currentIndex={currentIndex}
        answers={answers}
        onJump={setIndex}
        onClose={() => setGridOpen(false)}
        onSubmit={() => {
          setGridOpen(false);
          handleManualSubmit();
        }}
      />

      <ConfirmDialog
        open={submitConfirm}
        title="Submit with unanswered questions?"
        message={`You have ${unansweredCount} unanswered ${
          unansweredCount === 1 ? "question" : "questions"
        }. They will be marked as wrong. You can still come back and answer them before submitting.`}
        confirmLabel="Submit anyway"
        cancelLabel="Keep going"
        tone="danger"
        loading={submitting}
        onConfirm={handleConfirmSubmit}
        onCancel={() => setSubmitConfirm(false)}
      />

      <ConfirmDialog
        open={exitConfirm}
        title="Exit without submitting?"
        message="Your answers for this session will be discarded. This can't be undone."
        confirmLabel="Exit anyway"
        cancelLabel="Keep going"
        tone="danger"
        onConfirm={confirmExit}
        onCancel={() => setExitConfirm(false)}
      />
    </div>
  );
}

function QuickNav({
  questions,
  currentIndex,
  answers,
  onJump,
  onOpenGrid,
}: {
  questions: QuizQuestion[];
  currentIndex: number;
  answers: Record<string, number>;
  onJump: (index: number) => void;
  onOpenGrid: () => void;
}) {
  const stripRef = useRef<HTMLDivElement>(null);

  // Keep the current question's pill in view as the student moves.
  useEffect(() => {
    const el = stripRef.current?.querySelector<HTMLElement>(`[data-idx="${currentIndex}"]`);
    el?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [currentIndex]);

  return (
    <div className="flex items-center gap-2 mb-5">
      <div ref={stripRef} className="flex-1 min-w-0 flex gap-1.5 overflow-x-auto scrollbar-hide py-1">
        {questions.map((q, i) => (
          <NavPill
            key={q.id}
            index={i}
            isCurrent={i === currentIndex}
            isAnswered={answers[q.id] !== undefined}
            onClick={() => onJump(i)}
          />
        ))}
      </div>
      <button
        type="button"
        onClick={onOpenGrid}
        className="shrink-0 w-10 h-10 rounded-lg border border-bg-border bg-bg-secondary text-text-secondary hover:text-text-primary flex items-center justify-center transition"
        aria-label="Show all questions"
      >
        <LayoutGrid size={18} />
      </button>
    </div>
  );
}

function NavPill({
  index,
  isCurrent,
  isAnswered,
  onClick,
  size = "sm",
}: {
  index: number;
  isCurrent: boolean;
  isAnswered: boolean;
  onClick: () => void;
  size?: "sm" | "lg";
}) {
  return (
    <button
      type="button"
      data-idx={index}
      onClick={onClick}
      className={classNames(
        "shrink-0 rounded-full border text-sm font-semibold tabular-nums transition",
        size === "lg" ? "w-full aspect-square max-w-[52px] mx-auto" : "w-9 h-9",
        isCurrent
          ? "bg-brand-primary border-brand-primary text-white"
          : isAnswered
          ? "bg-brand-primary/10 border-brand-primary/30 text-brand-primary"
          : "bg-bg-secondary border-bg-border text-text-secondary hover:border-brand-primary/40"
      )}
      aria-label={`Question ${index + 1}${isAnswered ? ", answered" : ", not answered"}`}
      aria-current={isCurrent ? "step" : undefined}
    >
      {index + 1}
    </button>
  );
}

function QuestionGridSheet({
  open,
  questions,
  currentIndex,
  answers,
  onJump,
  onClose,
  onSubmit,
}: {
  open: boolean;
  questions: QuizQuestion[];
  currentIndex: number;
  answers: Record<string, number>;
  onJump: (index: number) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  if (!open) return null;
  const answered = questions.filter((q) => answers[q.id] !== undefined).length;

  return (
    <div
      className="fixed inset-0 !m-0 z-40 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="All questions"
        className="animate-sheet-up bg-bg-secondary w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border-t sm:border border-bg-border shadow-2xl max-h-[85dvh] flex flex-col"
        style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <div>
            <h3 className="text-lg font-bold text-text-primary">All questions</h3>
            <p className="text-sm text-text-secondary mt-0.5">
              {answered} of {questions.length} answered
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-lg hover:bg-bg-tertiary text-text-muted flex items-center justify-center"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex items-center gap-4 px-5 pb-3 text-xs font-medium text-text-secondary">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-brand-primary/10 border border-brand-primary/30" />
            Answered
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-bg-secondary border border-bg-border" />
            Not answered
          </span>
        </div>

        <div className="overflow-y-auto px-5 py-2 grid grid-cols-6 sm:grid-cols-8 gap-2">
          {questions.map((q, i) => (
            <NavPill
              key={q.id}
              index={i}
              size="lg"
              isCurrent={i === currentIndex}
              isAnswered={answers[q.id] !== undefined}
              onClick={() => {
                onJump(i);
                onClose();
              }}
            />
          ))}
        </div>

        <div className="px-5 pt-4">
          <Button fullWidth onClick={onSubmit}>
            <Send size={16} />
            Submit quiz
          </Button>
        </div>
      </div>
    </div>
  );
}
