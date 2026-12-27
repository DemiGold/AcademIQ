import type { Question } from "../../lib/types";

/** Everything the results page shows, passed along when a quiz ends. */
export interface QuizResult {
  /** The quiz's own ID, also used to see whether it has been sent yet. */
  quizId: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  topicId: string | null;
  topicName: string | null;
  questions: Question[];
  answers: Record<string, number>;
  durationSeconds: number;
  timeTaken: number;
}
