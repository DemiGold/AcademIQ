import type { QuizMode, QuizQuestion } from "./types";

/**
 * What a quiz leaves on the phone, kept separately for each account so two
 * students can share a device. Every function survives missing, full or
 * corrupted storage: it reports failure instead of throwing.
 */

export interface QuizConfig {
  /** The ID the server gave this quiz. */
  sessionId: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  topicId: string | null;
  topicName: string | null;
  /** Missing on a quiz started before version 2, which the server never issued. */
  mode?: QuizMode;
  questions: QuizQuestion[];
  startedAt: number;
  durationSeconds: number;
}

export interface QuizProgress {
  sessionId: string;
  currentIndex: number;
  answers: Record<string, number>;
  /** Questions marked during the quiz, to report afterwards. */
  flagged?: string[];
}

/** Answers in the shape version 1 sent them. */
export type OldAnswers = { question_id: string; selected_index: number | null }[];

/** A finished quiz the server has not confirmed yet. */
export interface PendingQuiz {
  /** Same ID on every try, so the server never stores it twice. */
  id: string;
  userId: string;
  courseId: string;
  courseCode: string;
  title: string;
  /** A list means the quiz was started before version 2. */
  answers: Record<string, number> | OldAnswers;
  secondsTaken?: number;
  flagged?: string[];
  savedAt: number;
  /** Set when the server refused it. It is then no longer sent automatically. */
  error?: string;
}

// The questions are written once; only the small progress entry changes per tap.
const configKey = (userId: string) => `academiq-quiz:${userId}`;
const progressKey = (userId: string) => `academiq-quiz-progress:${userId}`;
const outboxKey = (userId: string) => `academiq-quiz-outbox:${userId}`;

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function remove(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // storage unavailable: nothing to remove
  }
}

function isConfig(v: unknown): v is QuizConfig {
  const c = v as QuizConfig | null;
  return (
    !!c &&
    typeof c.sessionId === "string" &&
    typeof c.courseId === "string" &&
    typeof c.courseCode === "string" &&
    typeof c.startedAt === "number" &&
    typeof c.durationSeconds === "number" &&
    Array.isArray(c.questions) &&
    c.questions.length > 0
  );
}

export function saveConfig(userId: string, config: QuizConfig): boolean {
  remove(progressKey(userId));
  return write(configKey(userId), config);
}

export function saveProgress(userId: string, progress: QuizProgress): boolean {
  return write(progressKey(userId), progress);
}

export function loadQuiz(
  userId: string
): { config: QuizConfig; progress: QuizProgress } | null {
  const config = read(configKey(userId));
  if (!isConfig(config)) {
    clearQuiz(userId);
    return null;
  }
  // Already handed in: the app closed before the results page opened.
  if (loadOutbox(userId).some((i) => i.id === config.sessionId)) {
    clearQuiz(userId);
    return null;
  }
  const saved = read(progressKey(userId)) as QuizProgress | null;
  const matches =
    saved?.sessionId === config.sessionId &&
    typeof saved.answers === "object" &&
    saved.answers !== null;
  const index = matches && Number.isInteger(saved.currentIndex) ? saved.currentIndex : 0;
  return {
    config,
    progress: {
      sessionId: config.sessionId,
      answers: matches ? saved.answers : {},
      flagged: matches ? (saved.flagged ?? []) : [],
      currentIndex: Math.min(Math.max(0, index), config.questions.length - 1),
    },
  };
}

export function clearQuiz(userId: string) {
  remove(configKey(userId));
  remove(progressKey(userId));
}

export function loadOutbox(userId: string): PendingQuiz[] {
  const items = read(outboxKey(userId));
  if (!Array.isArray(items)) return [];
  return (items as PendingQuiz[]).filter(
    (i) => !!i && typeof i.id === "string" && i.userId === userId && typeof i.answers === "object" && !!i.answers
  );
}

export function saveOutbox(userId: string, items: PendingQuiz[]): boolean {
  if (items.length === 0) {
    remove(outboxKey(userId));
    return true;
  }
  return write(outboxKey(userId), items);
}
