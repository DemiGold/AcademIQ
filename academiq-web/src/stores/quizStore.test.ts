import { beforeEach, describe, expect, it, vi } from "vitest";
import { storage } from "../test/setup";
import type { QuizQuestion } from "../lib/types";
import { useQuizStore } from "./quizStore";
import { useOutboxStore } from "./outboxStore";

const questions = ["q1", "q2", "q3"].map((id) => ({ id, options: ["a", "b"] }) as QuizQuestion);
const quiz = {
  sessionId: "quiz-1",
  mode: "practice" as const,
  courseId: "c1",
  courseCode: "MTH101",
  courseName: "Maths",
  topicId: null,
  topicName: null,
  questions,
  durationSeconds: 600,
};
const store = () => useQuizStore.getState();

/** What happens when the app is closed and opened again. */
const reopen = (userId: string) => {
  useQuizStore.setState({ ...useQuizStore.getInitialState() }, true);
  useOutboxStore.setState({ ...useOutboxStore.getInitialState() }, true);
  store().loadFor(userId);
  useOutboxStore.getState().loadFor(userId);
};

beforeEach(() => {
  vi.useFakeTimers({ now: 1_800_000_000_000 });
  reopen("ada");
});

describe("an unfinished quiz", () => {
  it("comes back with its answers, place and the right time left", () => {
    store().startQuiz(quiz);
    store().selectAnswer("q1", 1);
    store().setIndex(2);
    const id = store().sessionId;
    vi.setSystemTime(Date.now() + 120_000);
    reopen("ada");
    expect(store()).toMatchObject({ sessionId: id, answers: { q1: 1 }, currentIndex: 2, timeLeft: 480 });
    expect(store().questions).toHaveLength(3);
  });

  it("comes back with no time left if it ran out while closed", () => {
    store().startQuiz(quiz);
    store().selectAnswer("q1", 1);
    vi.setSystemTime(Date.now() + 3_600_000);
    reopen("ada");
    expect(store()).toMatchObject({ timeLeft: 0, answers: { q1: 1 } });
  });

  it("is never shown to another student on the same phone", () => {
    store().startQuiz(quiz);
    store().selectAnswer("q1", 1);
    store().loadFor(null);
    expect(store().sessionId).toBeUndefined();
    store().loadFor("bola");
    expect(store()).toMatchObject({ sessionId: undefined, answers: {} });
    store().startQuiz({ ...quiz, sessionId: "quiz-2", courseCode: "PHY101" });
    store().loadFor("ada");
    expect(store()).toMatchObject({ courseCode: "MTH101", answers: { q1: 1 } });
  });

  it("is not overwritten when the login is refreshed", () => {
    store().startQuiz(quiz);
    store().selectAnswer("q1", 1);
    storage.full = true;
    store().selectAnswer("q2", 0);
    store().loadFor("ada");
    expect(store().answers).toEqual({ q1: 1, q2: 0 });
  });

  it("does not mix in answers from an earlier quiz", () => {
    store().startQuiz(quiz);
    store().selectAnswer("q1", 1);
    store().startQuiz({ ...quiz, sessionId: "quiz-2" });
    reopen("ada");
    expect(store().answers).toEqual({});
  });

  it("keeps questions flagged for reporting", () => {
    store().startQuiz(quiz);
    store().toggleFlag("q1");
    store().toggleFlag("q2");
    store().toggleFlag("q1");
    reopen("ada");
    expect(store().flagged).toEqual(["q2"]);
  });

  it("is forgotten when discarded", () => {
    store().startQuiz(quiz);
    store().reset();
    reopen("ada");
    expect(store().sessionId).toBeUndefined();
  });

  it("is not offered again once handed in", () => {
    store().startQuiz(quiz);
    useOutboxStore.getState().add({
      id: store().sessionId!,
      userId: "ada",
      courseId: "c1",
      courseCode: "MTH101",
      title: "Maths",
      answers: {},
      savedAt: 0,
    });
    reopen("ada");
    expect(store().sessionId).toBeUndefined();
    expect(useOutboxStore.getState().items).toHaveLength(1);
  });

  it("still works when the phone's storage is full or damaged", () => {
    storage.full = true;
    store().startQuiz(quiz);
    store().selectAnswer("q1", 1);
    expect(store().answers).toEqual({ q1: 1 });
    storage.full = false;
    storage.setItem("academiq-quiz:ada", "{broken");
    reopen("ada");
    expect(store().sessionId).toBeUndefined();
  });

  it("does not rewrite the phone's storage every second", () => {
    store().startQuiz(quiz);
    const write = vi.spyOn(storage, "setItem");
    for (let i = 0; i < 30; i++) {
      vi.advanceTimersByTime(1000);
      store().tick();
    }
    expect(store().timeLeft).toBe(570);
    expect(write).not.toHaveBeenCalled();
  });
});
