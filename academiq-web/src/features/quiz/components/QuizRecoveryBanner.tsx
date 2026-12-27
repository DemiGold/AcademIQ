import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Clock, CloudOff, AlertTriangle } from "lucide-react";
import Button from "../../../components/ui/Button";
import ConfirmDialog from "../../../components/ui/ConfirmDialog";
import { useQuizStore } from "../../../stores/quizStore";
import { useOutboxStore } from "../../../stores/outboxStore";
import { sendWaitingQuizzes } from "../../../services/quizSync";
import type { PendingQuiz } from "../../../lib/quizStorage";

const box = "rounded-xl border border-bg-border bg-bg-secondary p-4 flex flex-col sm:flex-row sm:items-center gap-3";

/** Offers to resume an unfinished quiz, and shows finished ones not yet sent. */
export default function QuizRecoveryBanner() {
  const items = useOutboxStore((s) => s.items);
  const waiting = items.filter((i) => !i.error);
  const refused = items.filter((i) => i.error);

  return (
    <div className="space-y-3 mb-5 empty:hidden">
      <UnfinishedQuiz />
      {waiting.length > 0 && <WaitingToSend items={waiting} />}
      {refused.map((item) => (
        <Refused key={item.id} item={item} />
      ))}
    </div>
  );
}

function UnfinishedQuiz() {
  const navigate = useNavigate();
  const sessionId = useQuizStore((s) => s.sessionId);
  const courseCode = useQuizStore((s) => s.courseCode);
  const total = useQuizStore((s) => s.questions?.length ?? 0);
  const answered = useQuizStore((s) => Object.keys(s.answers).length);
  const timeLeft = useQuizStore((s) => s.timeLeft);
  const tick = useQuizStore((s) => s.tick);
  const reset = useQuizStore((s) => s.reset);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!sessionId) return;
    tick();
    const timer = setInterval(tick, 5000);
    return () => clearInterval(timer);
  }, [sessionId, tick]);

  const over = timeLeft === 0;
  // Nothing was answered and the time is gone: there is nothing to save.
  if (!sessionId || (over && answered === 0)) return null;

  const minutes = Math.ceil(timeLeft / 60);

  return (
    <div className={box} role="status">
      <Clock size={20} className="text-brand-primary shrink-0 hidden sm:block" />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-text-primary">
          {over
            ? `Time ended on your ${courseCode} quiz`
            : `Unfinished ${courseCode} quiz, ${minutes} ${minutes === 1 ? "minute" : "minutes"} left`}
        </div>
        <div className="text-sm text-text-secondary">
          {answered} of {total} answered
        </div>
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => setConfirming(true)} className="flex-1 sm:flex-none">
          Discard
        </Button>
        {/* The quiz page submits by itself when the time is up. */}
        <Button onClick={() => navigate(`/quiz/${courseCode}`)} className="flex-1 sm:flex-none">
          {over ? "Submit answers" : "Resume"}
        </Button>
      </div>
      <ConfirmDialog
        open={confirming}
        title="Discard this quiz?"
        message={`Your ${answered} ${answered === 1 ? "answer" : "answers"} will be lost. This can't be undone.`}
        confirmLabel="Discard"
        cancelLabel="Keep it"
        tone="danger"
        onConfirm={() => {
          setConfirming(false);
          reset();
        }}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}

function WaitingToSend({ items }: { items: PendingQuiz[] }) {
  const [sending, setSending] = useState(false);
  const send = async () => {
    setSending(true);
    await sendWaitingQuizzes();
    setSending(false);
  };
  return (
    <div className={box} role="status">
      <CloudOff size={20} className="text-brand-warning shrink-0 hidden sm:block" />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-text-primary">
          {items.length === 1
            ? `Your ${items[0].courseCode} quiz is waiting to send`
            : `${items.length} quizzes are waiting to send`}
        </div>
        <div className="text-sm text-text-secondary">
          Saved on this phone. We'll send it when you're back online.
        </div>
      </div>
      <Button variant="secondary" onClick={send} loading={sending}>
        Send now
      </Button>
    </div>
  );
}

function Refused({ item }: { item: PendingQuiz }) {
  const remove = useOutboxStore((s) => s.remove);
  const setError = useOutboxStore((s) => s.setError);
  return (
    <div className={box} role="alert">
      <AlertTriangle size={20} className="text-brand-danger shrink-0 hidden sm:block" />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-text-primary">
          Your {item.courseCode} quiz couldn't be saved
        </div>
        <div className="text-sm text-text-secondary">{item.error}</div>
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => remove(item.id)} className="flex-1 sm:flex-none">
          Remove
        </Button>
        <Button
          onClick={() => {
            setError(item.id, undefined);
            void sendWaitingQuizzes();
          }}
          className="flex-1 sm:flex-none"
        >
          Try again
        </Button>
      </div>
    </div>
  );
}
