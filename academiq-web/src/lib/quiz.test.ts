import { describe, expect, it } from "vitest";
import { quizSize, secondsLeft } from "./quiz";
import { registerStep2Schema } from "./validation";

describe("quizSize", () => {
  it.each([
    [10, 250, 10],
    [50, 30, 30],
    [0, 30, 30],
    [0, 200, 200],
    [0, 201, 200],
    [0, 1000, 200],
    [10, 0, 0],
  ])("asked for %i of %i gives %i", (requested, available, expected) => {
    expect(quizSize(requested, available)).toBe(expected);
  });
});

describe("secondsLeft", () => {
  const start = 1_000_000;
  it("counts down by the clock, even if the app was closed", () => {
    expect(secondsLeft(start, 600, start + 90_500)).toBe(510);
  });
  it("stops at zero", () => {
    expect(secondsLeft(start, 600, start + 86_400_000)).toBe(0);
  });
  it("never gives extra time if the phone's clock moves back", () => {
    expect(secondsLeft(start, 600, start - 3_600_000)).toBe(600);
  });
});

describe("student ID at registration", () => {
  const valid = (student_id: string) =>
    registerStep2Schema.safeParse({
      student_id,
      faculty: "Science",
      department: "Physics",
      academic_year: "Year 1",
    }).success;

  it.each(["202612345678AB", "202712345678AB", "202712345678ab", "240801001"])(
    "accepts %s",
    (id) => expect(valid(id)).toBe(true)
  );
  it.each(["202512345678AB", "202812345678AB", "20271234567AB", "202712345678A", "24080100", "2408010011", "", "x202712345678AB"])(
    "refuses %j",
    (id) => expect(valid(id)).toBe(false)
  );
});
