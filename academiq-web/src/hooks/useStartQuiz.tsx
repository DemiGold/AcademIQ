import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createQuiz, type QuizRequest } from "../services/api";
import { useQuizStore } from "../stores/quizStore";
import { chapterName } from "../lib/utils";
import ConfirmDialog from "../components/ui/ConfirmDialog";

export interface QuizStart extends QuizRequest {
  courseCode: string;
  courseName: string;
  topicName?: string | null;
}

/** Starts a quiz, but asks first if that would throw away an unfinished one. */
export function useStartQuiz() {
  const navigate = useNavigate();
  const [waiting, setWaiting] = useState<QuizStart | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const begin = async (input: QuizStart) => {
    setWaiting(null);
    setStarting(true);
    setError(null);
    try {
      const quiz = await createQuiz(input);
      useQuizStore.getState().startQuiz({
        sessionId: quiz.quiz_id,
        courseId: input.courseId,
        courseCode: input.courseCode,
        courseName: input.courseName,
        topicId: input.topicId ?? null,
        topicName: input.topicName ? chapterName(input.topicName) : null,
        mode: input.mode,
        questions: quiz.questions,
        durationSeconds: quiz.duration_seconds,
      });
      navigate(`/quiz/${input.courseCode}`);
    } catch (err) {
      const message = (err as Error).message;
      setError(/fetch|network/i.test(message) ? "You need a connection to start a quiz. Check it and try again." : message);
      setStarting(false);
    }
  };

  const startQuiz = (input: QuizStart) => {
    const { sessionId, answers } = useQuizStore.getState();
    if (sessionId && Object.keys(answers).length > 0) setWaiting(input);
    else void begin(input);
  };

  const { courseCode, questions, answers } = useQuizStore.getState();
  const quizDialog = (
    <ConfirmDialog
      open={waiting !== null}
      title="Start a new quiz?"
      message={`You haven't finished your ${courseCode ?? ""} quiz (${Object.keys(answers).length} of ${
        questions?.length ?? 0
      } answered). Starting a new one discards it.`}
      confirmLabel="Discard and start"
      cancelLabel="Keep it"
      tone="danger"
      onConfirm={() => waiting && void begin(waiting)}
      onCancel={() => setWaiting(null)}
    />
  );
  const quizError = error && (
    <p role="alert" className="text-sm text-brand-danger">
      {error}
    </p>
  );

  return { startQuiz, starting, quizDialog, quizError };
}
