import { useEffect, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { CloudOff } from "lucide-react";
import Button from "../../components/ui/Button";
import { useOutboxStore } from "../../stores/outboxStore";
import { useQuizStore } from "../../stores/quizStore";
import { sendWaitingQuizzes } from "../../services/quizSync";

/** A finished quiz the server hasn't confirmed. Opens the result by itself once it has. */
export default function WaitingPage() {
  const { quizId = "" } = useParams<{ quizId: string }>();
  const navigate = useNavigate();
  const item = useOutboxStore((s) => s.items.find((i) => i.id === quizId));
  const attemptId = useOutboxStore((s) => s.sent[quizId]);
  const [flagged] = useState(item?.flagged);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const quiz = useQuizStore.getState();
    if (quiz.sessionId === quizId) quiz.reset();
  }, [quizId]);

  useEffect(() => {
    if (attemptId) navigate(`/attempts/${attemptId}`, { replace: true, state: { quizId, flagged } });
  }, [attemptId, flagged, navigate, quizId]);

  if (!item) return attemptId ? null : <Navigate to="/revise" replace />;

  const answered = Array.isArray(item.answers)
    ? item.answers.filter((a) => a.selected_index !== null).length
    : Object.keys(item.answers).length;

  return (
    <div className="max-w-md mx-auto text-center py-10">
      <CloudOff size={28} className="text-text-muted mx-auto mb-4" />
      <h1 className="text-xl font-bold text-text-primary">
        {item.error ? "This quiz couldn't be marked" : "Your quiz is saved on this phone"}
      </h1>
      <p className="text-base text-text-secondary mt-2 mb-6">
        {item.error ??
          `All ${answered} answers are safe. We'll send them when you're back online, then show your score here.`}
      </p>
      <div className="flex flex-col gap-2.5">
        <Button
          loading={sending}
          onClick={async () => {
            setSending(true);
            useOutboxStore.getState().setError(item.id, undefined);
            await sendWaitingQuizzes();
            setSending(false);
          }}
        >
          Try sending now
        </Button>
        <Button variant="secondary" onClick={() => navigate("/dashboard")}>
          Go to Home
        </Button>
      </div>
    </div>
  );
}
