import { GRADES, type Grade } from "../../lib/gpa";
import { emptyCourse, type DraftCourse } from "./draftCourse";

// Same key and shape as version 1, so nobody's list is lost.
const KEY = "academiq-cgpa-v2";

export function loadCalculator(): DraftCourse[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]") as { code?: string; units?: number; grade?: string }[];
    if (!Array.isArray(list)) return [];
    return list.map((c) => ({
      ...emptyCourse(),
      code: String(c.code ?? ""),
      units: Number.isFinite(c.units) ? String(Math.min(12, Math.max(0, Math.trunc(c.units!)))) : "",
      grade: GRADES.includes(c.grade as Grade) ? (c.grade as Grade) : "",
    }));
  } catch {
    return [];
  }
}

export function saveCalculator(courses: DraftCourse[]) {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify(courses.map((c) => ({ id: c.key, code: c.code, units: parseInt(c.units) || 0, grade: c.grade })))
    );
  } catch {
    // Storage full or blocked: the calculator still works for this visit.
  }
}
