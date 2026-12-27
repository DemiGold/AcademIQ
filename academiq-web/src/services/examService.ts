import { supabase } from "./supabase";
import type { ExamAnswer } from "../lib/types";

/** The server looked at the quiz and refused it. Sending it again won't help. */
export class QuizRejectedError extends Error {}

const SEND_TIMEOUT_MS = 15_000;

/** True when the database itself refused the data, not when the connection failed. */
export function isRejection(error: { code?: string; message: string }): boolean {
  const code = error.code ?? "";
  if (code === "P0001") return !/not signed in/i.test(error.message);
  return code.startsWith("22") || code === "23503" || code === "23514";
}

export async function submitExamAttempt(
  clientUuid: string,
  courseId: string,
  answers: ExamAnswer[]
): Promise<string> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  // Covers the whole call, including a login refresh stuck on a bad connection.
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("The connection timed out"));
    }, SEND_TIMEOUT_MS);
  });

  try {
    const { data, error } = await Promise.race([
      supabase
        .rpc("submit_attempt", {
          p_client_uuid: clientUuid,
          p_course_id: courseId,
          p_answers: answers,
        })
        .abortSignal(controller.signal),
      timeout,
    ]);
    if (error) {
      throw isRejection(error) ? new QuizRejectedError(error.message) : new Error(error.message);
    }
    return data as string;
  } finally {
    clearTimeout(timer);
  }
}
