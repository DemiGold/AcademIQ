import { describe, expect, it } from "vitest";
import type { Course, PracticeSummary } from "../../lib/types";
import { nextStep, quizAverage } from "./nextStep";

const course = (code: string, more: Partial<Course> = {}) =>
  ({ id: code, code, name: code, topics: 10, topics_read: 0, available_questions: 50, last_opened_at: null, ...more }) as Course;
const taken = (attempts: number, average: number | null, mistakes = 0) =>
  ({ course_id: "x", course_code: "X", course_name: "X", attempts, average, best: average, last_at: null, mistakes, saved: 0 });
const practice = (courses: PracticeSummary["courses"], weak_topics: PracticeSummary["weak_topics"] = []) => ({ courses, weak_topics });
const weak = { topic_id: "t1", topic_name: "02. Demand", course_id: "x", course_code: "ECO101", answers: 10, percent: 40 };

describe("nextStep", () => {
  const opened = [
    course("OLD", { last_opened_at: "2026-12-01", topics_read: 2 }),
    course("DONE", { last_opened_at: "2026-12-20", topics_read: 10 }),
    course("NEW", { last_opened_at: "2026-12-10", topics_read: 3 }),
  ];
  it("continues the last unfinished course", () => {
    expect(nextStep(opened, opened, practice([taken(1, 50, 4)]), true)?.to).toBe("/courses/NEW/study");
  });
  it("never sends a free student to locked notes", () => {
    expect(nextStep(opened, opened, practice([taken(1, 50, 4)]), false)?.to).toBe("/revise?tab=mistakes");
  });
  it("then suggests the weakest chapter", () => {
    expect(nextStep([], [], practice([taken(1, 50)], [weak]), true)?.title).toBe("Demand");
  });
  it("offers a first quiz only when it knows there were none", () => {
    const mine = [course("EMPTY", { available_questions: 0 }), course("GST102")];
    expect(nextStep(mine, mine, practice([taken(0, null)]), false)?.title).toBe("Take your first quiz");
    expect(nextStep(mine, mine, undefined, false)?.title).toBe("Practise GST102");
  });
  it("suggests nothing without courses", () => {
    expect(nextStep([], [], practice([]), true)).toBeNull();
  });
});

describe("quizAverage", () => {
  it("weighs courses by quizzes taken", () => {
    expect(quizAverage(practice([taken(3, 80), taken(1, 40), taken(0, null)]))).toBe(70);
    expect(quizAverage(practice([]))).toBeNull();
  });
});
