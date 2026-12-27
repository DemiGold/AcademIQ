import { create } from "zustand";
import { generateUUID } from "../lib/utils";
import { secondsLeft } from "../lib/quiz";
import {
  clearQuiz,
  loadQuiz,
  saveConfig,
  saveProgress,
  type QuizConfig,
} from "../lib/quizStorage";

export type StartQuizInput = Omit<QuizConfig, "sessionId" | "startedAt">;

interface QuizState extends Partial<QuizConfig> {
  /** The account this quiz belongs to. */
  ownerId: string | null;
  currentIndex: number;
  answers: Record<string, number>;
  timeLeft: number;

  /** Switches to an account and brings back its unfinished quiz, if any. */
  loadFor: (userId: string | null) => void;
  startQuiz: (config: StartQuizInput) => void;
  selectAnswer: (questionId: string, optionIndex: number) => void;
  setIndex: (index: number) => void;
  tick: () => void;
  /** Forgets the quiz, on screen and on the phone. */
  reset: () => void;
}

const EMPTY_STATE = {
  sessionId: undefined,
  courseId: undefined,
  courseCode: undefined,
  courseName: undefined,
  topicId: undefined,
  topicName: undefined,
  questions: undefined,
  startedAt: undefined,
  durationSeconds: undefined,
  currentIndex: 0,
  answers: {},
  timeLeft: 0,
};

export const useQuizStore = create<QuizState>()((set, get) => {
  const persistProgress = () => {
    const { ownerId, sessionId, currentIndex, answers } = get();
    if (ownerId && sessionId) saveProgress(ownerId, { sessionId, currentIndex, answers });
  };

  return {
    ...EMPTY_STATE,
    ownerId: null,

    loadFor: (userId) => {
      if (get().ownerId === userId) return;
      const saved = userId ? loadQuiz(userId) : null;
      set({
        ...EMPTY_STATE,
        ownerId: userId,
        ...(saved && {
          ...saved.config,
          answers: saved.progress.answers,
          currentIndex: saved.progress.currentIndex,
          timeLeft: secondsLeft(saved.config.startedAt, saved.config.durationSeconds),
        }),
      });
    },

    startQuiz: (input) => {
      const config: QuizConfig = {
        ...input,
        sessionId: generateUUID(),
        startedAt: Date.now(),
      };
      const { ownerId } = get();
      if (ownerId) saveConfig(ownerId, config);
      set({ ...config, currentIndex: 0, answers: {}, timeLeft: config.durationSeconds });
    },

    selectAnswer: (questionId, optionIndex) => {
      set({ answers: { ...get().answers, [questionId]: optionIndex } });
      persistProgress();
    },

    setIndex: (index) => {
      const qs = get().questions;
      if (!qs) return;
      set({ currentIndex: Math.max(0, Math.min(qs.length - 1, index)) });
      persistProgress();
    },

    // Recomputed from the start time, so a sleeping tab or closed app can't pause it.
    // Not written to the phone: the start time is enough to work it out again.
    tick: () => {
      const { startedAt, durationSeconds, timeLeft } = get();
      if (!startedAt || !durationSeconds) return;
      const remaining = secondsLeft(startedAt, durationSeconds);
      if (remaining !== timeLeft) set({ timeLeft: remaining });
    },

    reset: () => {
      const { ownerId } = get();
      if (ownerId) clearQuiz(ownerId);
      set(EMPTY_STATE);
    },
  };
});
