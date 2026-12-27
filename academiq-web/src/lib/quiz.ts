/** The server refuses more than this many answers in one attempt. */
export const MAX_QUIZ_QUESTIONS = 200;

/** How many questions a quiz will have. `requested` of 0 means "all". */
export function quizSize(requested: number, available: number): number {
  const wanted = requested === 0 ? available : Math.min(requested, available);
  return Math.min(wanted, MAX_QUIZ_QUESTIONS);
}

/** Seconds left by the clock on the wall, never below 0 or above the full time. */
export function secondsLeft(
  startedAt: number,
  durationSeconds: number,
  now: number = Date.now()
): number {
  const elapsed = Math.floor((now - startedAt) / 1000);
  return Math.min(durationSeconds, Math.max(0, durationSeconds - elapsed));
}
