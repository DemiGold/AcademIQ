import type { Grade } from "../../lib/gpa";

export interface DraftCourse {
  key: string;
  course_id: string | null;
  code: string;
  title: string | null;
  /** Empty while the student is still typing. */
  units: string;
  grade: Grade | "";
  counts: boolean;
}

export const emptyCourse = (): DraftCourse => ({
  key: Math.random().toString(36).slice(2),
  course_id: null,
  code: "",
  title: null,
  units: "",
  grade: "",
  counts: true,
});

export const toResult = (c: DraftCourse) => ({
  code: c.code,
  units: parseInt(c.units) || 0,
  grade: c.grade || null,
  counts: c.counts,
});
