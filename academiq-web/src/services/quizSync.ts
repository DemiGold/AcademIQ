import type { PendingQuiz } from "../lib/quizStorage";
import { useOutboxStore } from "../stores/outboxStore";
import { QuizRejectedError, submitExamAttempt } from "./examService";

export type SendResult =
  | { status: "sent"; attemptId: string }
  | { status: "waiting" }
  | { status: "rejected"; message: string };

const inFlight = new Map<string, Promise<SendResult>>();

/** Sends one quiz. Safe to call twice: a quiz already on its way is not sent again. */
export function sendQuiz(item: PendingQuiz): Promise<SendResult> {
  const running = inFlight.get(item.id);
  if (running) return running;

  const run = (async (): Promise<SendResult> => {
    // Never send one student's quiz while another is logged in.
    if (useOutboxStore.getState().ownerId !== item.userId) return { status: "waiting" };
    try {
      const attemptId = await submitExamAttempt(item.id, item.courseId, item.answers);
      useOutboxStore.getState().remove(item.id);
      return { status: "sent", attemptId };
    } catch (err) {
      if (err instanceof QuizRejectedError) return { status: "rejected", message: err.message };
      return { status: "waiting" };
    }
  })().finally(() => inFlight.delete(item.id));

  inFlight.set(item.id, run);
  return run;
}

/** Tries everything still waiting. Stops at the first connection failure. */
export async function sendWaitingQuizzes(): Promise<void> {
  const waiting = useOutboxStore.getState().items.filter((i) => !i.error);
  for (const item of waiting) {
    const result = await sendQuiz(item);
    if (result.status === "rejected") {
      useOutboxStore.getState().setError(item.id, result.message);
    }
    if (result.status === "waiting") return;
  }
}

const RETRY_MS = 30_000;

/** Retries when the phone comes back online, when the app is reopened, and every 30 s. */
export function startQuizSync(): () => void {
  const send = () => {
    if (document.visibilityState === "visible") void sendWaitingQuizzes();
  };
  // Also runs when an account is loaded, which is when its saved quizzes appear.
  const unsubscribe = useOutboxStore.subscribe((state, prev) => {
    if (state.ownerId && state.ownerId !== prev.ownerId) setTimeout(send, 0);
  });
  window.addEventListener("online", send);
  document.addEventListener("visibilitychange", send);
  const timer = setInterval(send, RETRY_MS);
  send();
  return () => {
    unsubscribe();
    window.removeEventListener("online", send);
    document.removeEventListener("visibilitychange", send);
    clearInterval(timer);
  };
}
