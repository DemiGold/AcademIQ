import type { Course, Semester } from "../../lib/types";

/**
 * The courses offered in one semester. `level` is null for admins and for
 * students whose level isn't open yet: they see every level. A course nobody
 * has placed yet is only ever sent to admins, and is always shown to them.
 */
export function coursesFor(courses: Course[], level: number | null, semester: Semester): Course[] {
  return courses.filter(
    (c) =>
      c.offerings.length === 0 ||
      c.offerings.some((o) => o.semester === semester && (level === null || o.level === level))
  );
}
