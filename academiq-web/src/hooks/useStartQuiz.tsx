import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuizStore, type StartQuizInput } from "../stores/quizStore";
import ConfirmDialog from "../components/ui/ConfirmDialog";

/** Starts a quiz, but asks first if that would throw away an unfinished one. */
export function useStartQuiz() {
  const navigate = useNavigate();
  const [waiting, setWaiting] = useState<StartQuizInput | null>(null);

  const begin = (input: StartQuizInput) => {
    useQuizStore.getState().startQuiz(input);
    navigate(`/quiz/${input.courseCode}`);
  };

  const startQuiz = (input: StartQuizInput) => {
    const { sessionId, answers } = useQuizStore.getState();
    if (sessionId && Object.keys(answers).length > 0) setWaiting(input);
    else begin(input);
  };

  const { courseCode, questions, answers } = useQuizStore.getState();
  const startQuizDialog = (
    <ConfirmDialog
      open={waiting !== null}
      title="Start a new quiz?"
      message={`You haven't finished your ${courseCode ?? ""} quiz (${
        Object.keys(answers).length
      } of ${questions?.length ?? 0} answered). Starting a new one discards it.`}
      confirmLabel="Discard and start"
      cancelLabel="Keep it"
      tone="danger"
      onConfirm={() => waiting && begin(waiting)}
      onCancel={() => setWaiting(null)}
    />
  );

  return { startQuiz, startQuizDialog };
}
