import { supabase } from "./supabase";
import type {
  AcademicSetup,
  Attempt,
  AttemptRow,
  Course,
  PracticeSummary,
  QuizMode,
  QuizQuestion,
  ReportReason,
  ReviewQuestion,
  RevisionSource,
  Semester,
  Submissions,
  Topic,
} from "../lib/types";
import type { Grade } from "../lib/gpa";

/** Every read and write the student app makes, except login and handing in a quiz. */
async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const fetchAcademicSetup = () => call<AcademicSetup>("get_academic_setup");
export const setMyLevel = (level: number) => call<void>("set_my_level", { p_level: level });

export const fetchCourses = () => call<Course[]>("list_my_courses");
export const fetchTopics = (courseId: string) => call<Topic[]>("list_course_topics", { p_course_id: courseId });
export const fetchNotes = (topicId: string) => call<string | null>("get_topic_notes", { p_topic_id: topicId });
export const markTopicsRead = (ids: string[]) => call<void>("mark_topics_read", { p_topic_ids: ids });

export interface QuizRequest {
  courseId: string;
  topicId?: string | null;
  /** 0 means as many as possible. */
  count?: number;
  mode: QuizMode;
  minutes?: number | null;
  source?: RevisionSource;
}
export const createQuiz = (q: QuizRequest) =>
  call<{ quiz_id: string; duration_seconds: number; questions: QuizQuestion[] }>("start_quiz", {
    p_course_id: q.courseId,
    p_topic_id: q.topicId ?? null,
    p_count: q.count ?? 0,
    p_mode: q.mode,
    p_minutes: q.minutes ?? null,
    p_source: q.source ?? null,
  });

export interface AttemptFilters {
  courseId?: string;
  since?: string;
  min?: number;
  max?: number;
}
export const fetchAttempts = (f: AttemptFilters, limit: number, offset = 0) =>
  call<{ total: number; rows: AttemptRow[] }>("list_my_attempts", {
    p_course_id: f.courseId ?? null,
    p_since: f.since ?? null,
    p_min: f.min ?? null,
    p_max: f.max ?? null,
    p_limit: limit,
    p_offset: offset,
  });
export const fetchAttempt = (id: string) => call<Attempt>("get_my_attempt", { p_attempt_id: id });
export const fetchPracticeSummary = () => call<PracticeSummary>("my_practice_summary");
export const fetchRevisionQuestions = (source: RevisionSource, courseId: string) =>
  call<ReviewQuestion[]>("list_revision_questions", { p_source: source, p_course_id: courseId });
export const setQuestionSaved = (id: string, saved: boolean) =>
  call<void>("set_question_saved", { p_question_id: id, p_saved: saved });

export const reportQuestion = (id: string, reason: ReportReason, details: string) =>
  call<"received" | "already_reported">("report_question", { p_question_id: id, p_reason: reason, p_details: details });
export interface CourseRequestInput {
  title: string;
  code: string;
  level: number;
  semester: Semester;
  department: string;
  details: string;
}
export const requestCourse = (r: CourseRequestInput) =>
  call<{ result: "received" | "already_requested" | "available"; code?: string }>("request_course", {
    p_title: r.title,
    p_code: r.code,
    p_level: r.level,
    p_semester: r.semester,
    p_department: r.department,
    p_details: r.details,
  });
export const fetchSubmissions = () => call<Submissions>("my_submissions");
export const markSubmissionsSeen = () => call<void>("mark_submissions_seen");

export interface SemesterCourse {
  course_id: string | null;
  course_code: string;
  course_title: string | null;
  units: number;
  grade: Grade | null;
  counts: boolean;
}
export interface SemesterRecord {
  id: string;
  session_start: number;
  level: number;
  semester: Semester;
  updated_at: string;
  courses: SemesterCourse[];
}
export async function fetchSemesters(): Promise<SemesterRecord[]> {
  const { data, error } = await supabase
    .from("student_semesters")
    .select("id, session_start, level, semester, updated_at, courses:student_course_results(course_id, course_code, course_title, units, grade, counts, position)")
    .order("session_start")
    .order("semester")
    .order("level")
    .order("position", { referencedTable: "student_course_results" });
  if (error) throw new Error(error.message);
  return data as unknown as SemesterRecord[];
}
export const saveSemester = (r: Omit<SemesterRecord, "id" | "updated_at"> & { id?: string; seen?: string }) =>
  call<string>("save_semester", {
    p_session_start: r.session_start,
    p_level: r.level,
    p_semester: r.semester,
    p_courses: r.courses,
    p_id: r.id ?? null,
    p_seen: r.seen ?? null,
  });
export async function deleteSemester(id: string): Promise<void> {
  const { error } = await supabase.from("student_semesters").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
