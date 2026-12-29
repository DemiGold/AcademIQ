import type { SemesterRecord } from "../../services/api";
import type { CourseResult } from "../../lib/gpa";

export const results = (record: SemesterRecord): CourseResult[] =>
  record.courses.map((c) => ({ code: c.course_code, units: c.units, grade: c.grade, counts: c.counts }));

export const allResults = (records: SemesterRecord[]): CourseResult[] => records.flatMap(results);
