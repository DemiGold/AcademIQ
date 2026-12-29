import { describe, expect, it } from "vitest";
import { calculate, classOf, formatGpa, repeatedCodes, type CourseResult } from "./gpa";

const c = (units: number, grade: CourseResult["grade"], counts = true): CourseResult => ({ code: "X", units, grade, counts });

describe("GPA", () => {
  it.each([["A", 5], ["B", 4], ["C", 3], ["D", 2], ["E", 1], ["F", 0]] as const)("%s is worth %i", (grade, points) => {
    expect(calculate([c(3, grade)]).gpa).toBe(points);
  });
  it("weighs courses by units", () => {
    expect(calculate([c(3, "A"), c(1, "F")])).toEqual({ gpa: 3.75, units: 4, points: 15, ungraded: 0 });
  });
  it("divides all points by all units, never averages semesters", () => {
    const first = [c(3, "C"), c(3, "C"), c(3, "C"), c(3, "C"), c(3, "C")]; // 15 units, 3.00
    const second = [...Array.from({ length: 4 }, () => c(3, "A")), ...Array.from({ length: 4 }, () => c(3, "B"))]; // 24 units, 4.50
    expect(formatGpa(calculate(first).gpa)).toBe("3.00");
    expect(formatGpa(calculate(second).gpa)).toBe("4.50");
    expect(formatGpa(calculate([...first, ...second]).gpa)).toBe("3.92"); // the average would be 3.75
  });
  it("counts an F", () => expect(calculate([c(2, "F")])).toMatchObject({ gpa: 0, units: 2 }));
  it("leaves out ungraded, excluded and zero-unit courses", () => {
    expect(calculate([c(3, "A"), c(3, null), c(3, "F", false), c(0, "F")])).toEqual({ gpa: 5, units: 3, points: 15, ungraded: 1 });
  });
  it("shows a dash when there is nothing to calculate", () => {
    expect(calculate([]).gpa).toBeNull();
    expect(formatGpa(null)).toBe("-");
    expect(classOf(null)).toBeNull();
  });
  it.each([[4.494, "4.49", "Second Class Upper"], [4.495, "4.50", "First Class"], [4.496, "4.50", "First Class"], [1.005, "1.01", null]])(
    "%d shows as %s and its class agrees",
    (gpa, shown, name) => {
      expect(formatGpa(gpa)).toBe(shown);
      expect(classOf(gpa)).toBe(name);
    }
  );
  it("spots repeated courses however they are typed", () => {
    expect(repeatedCodes([{ code: "MTH 101" }, { code: "mth101" }, { code: "PHY101" }, { code: "" }, { code: "" }])).toEqual(["MTH101"]);
  });
});
