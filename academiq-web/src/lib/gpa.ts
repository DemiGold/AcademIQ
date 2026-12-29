/**
 * The one GPA calculator, used by the public page and by saved records.
 *
 * Confirmed by the product owner: the grade points, and that CGPA is all points
 * divided by all units, never an average of semester GPAs.
 *
 * NOT confirmed by UNILAG, so kept together here and easy to change:
 *  - repeated courses: every entry counts
 *  - rounding: two decimals, and the class is read from the rounded figure
 *  - class bands: Third Class ends where published sources disagree, and no
 *    class is shown below it
 */
export const GRADES = ["A", "B", "C", "D", "E", "F"] as const;
export type Grade = (typeof GRADES)[number];

export const GPA_RULES = {
  points: { A: 5, B: 4, C: 3, D: 2, E: 1, F: 0 } satisfies Record<Grade, number>,
  decimals: 2,
  classes: [
    { from: 4.5, name: "First Class" },
    { from: 3.5, name: "Second Class Upper" },
    { from: 2.4, name: "Second Class Lower" },
    { from: 1.5, name: "Third Class" },
  ],
};

export interface CourseResult {
  code: string;
  units: number;
  /** null: not graded yet. */
  grade: Grade | null;
  /** false: left out of GPA and CGPA. */
  counts?: boolean;
}

export interface GpaTotal {
  /** null when nothing can be calculated yet. */
  gpa: number | null;
  units: number;
  points: number;
  /** Courses left out because they have no grade yet. */
  ungraded: number;
}

export function calculate(courses: CourseResult[]): GpaTotal {
  let units = 0;
  let points = 0;
  let ungraded = 0;
  for (const c of courses) {
    if (c.counts === false || !(c.units > 0)) continue;
    if (c.grade === null) {
      ungraded++;
      continue;
    }
    units += c.units;
    points += c.units * GPA_RULES.points[c.grade];
  }
  return { gpa: units > 0 ? points / units : null, units, points, ungraded };
}

/** Rounds half up on the exact decimal, so 4.495 becomes 4.50 and not 4.49. */
function round(value: number): number {
  const factor = 10 ** GPA_RULES.decimals;
  return Math.round(Number((value * factor).toFixed(6))) / factor;
}

export function formatGpa(gpa: number | null): string {
  return gpa === null ? "-" : round(gpa).toFixed(GPA_RULES.decimals);
}

export function classOf(gpa: number | null): string | null {
  if (gpa === null) return null;
  const rounded = round(gpa);
  return GPA_RULES.classes.find((c) => rounded >= c.from)?.name ?? null;
}

/** Codes that appear more than once, ignoring spaces. */
export function repeatedCodes(courses: { code: string }[]): string[] {
  const seen = new Map<string, number>();
  for (const { code } of courses) {
    const key = code.toUpperCase().replace(/\s+/g, "");
    if (key) seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  return [...seen].filter(([, n]) => n > 1).map(([code]) => code);
}
