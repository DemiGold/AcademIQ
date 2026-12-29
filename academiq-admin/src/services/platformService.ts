import { supabase } from "./supabase";

/** Admin calls added in AcademIQ 2.0. */
async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}
function check(error: { message: string; code?: string } | null, duplicate?: string) {
  if (error) throw new Error(error.code === "23505" && duplicate ? duplicate : error.message);
}

export type Semester = 1 | 2;

// ---------- Academic structure ----------
export interface Term {
  id: string;
  session_start: number;
  semester: Semester;
  starts_on: string | null;
  ends_on: string | null;
  is_active: boolean;
}
export interface Level {
  level: number;
  is_active: boolean;
}
export async function fetchTerms(): Promise<Term[]> {
  const { data, error } = await supabase.from("academic_terms").select("*").order("session_start", { ascending: false }).order("semester");
  check(error);
  return data as Term[];
}
export async function fetchLevels(): Promise<Level[]> {
  const { data, error } = await supabase.from("academic_levels").select("*").order("level");
  check(error);
  return data as Level[];
}
export async function addSession(start: number) {
  const { error } = await supabase.from("academic_terms").insert([1, 2].map((semester) => ({ session_start: start, semester })));
  check(error, "That session already exists.");
}
export async function updateTerm(id: string, dates: { starts_on: string | null; ends_on: string | null }) {
  check((await supabase.from("academic_terms").update(dates).eq("id", id)).error);
}
export const activateTerm = (id: string) => call<void>("admin_activate_term", { p_term_id: id });
export async function setLevelActive(level: number, is_active: boolean) {
  check((await supabase.from("academic_levels").update({ is_active }).eq("level", level)).error);
}

// ---------- Courses ----------
export interface Offering {
  level: number;
  semester: Semester;
  is_available: boolean;
}
export interface CourseRow {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  target_faculties: string[];
  credit_units: number | null;
  mock_questions: number | null;
  mock_minutes: number | null;
  created_at: string;
  offerings: Offering[];
}
export async function fetchAllCourses(): Promise<CourseRow[]> {
  const { data, error } = await supabase
    .from("courses")
    .select("id, code, name, is_active, target_faculties, credit_units, mock_questions, mock_minutes, created_at, offerings:course_offerings(level, semester, is_available)")
    .order("code");
  check(error);
  return data as unknown as CourseRow[];
}
export type CourseInput = Omit<CourseRow, "id" | "created_at">;
export async function saveCourse(id: string | null, { offerings, ...course }: CourseInput) {
  const taken = `Course code "${course.code}" already exists.`;
  let courseId = id;
  if (courseId) {
    check((await supabase.from("courses").update(course).eq("id", courseId)).error, taken);
  } else {
    const { data, error } = await supabase.from("courses").insert([course]).select("id").single();
    check(error, taken);
    courseId = data!.id as string;
  }
  // Add what is new before removing what is gone, so a dropped connection can't leave the course unplaced.
  if (offerings.length > 0) {
    check((await supabase.from("course_offerings").upsert(offerings.map((o) => ({ ...o, course_id: courseId })))).error);
  }
  const { data: current, error } = await supabase.from("course_offerings").select("level, semester").eq("course_id", courseId);
  check(error);
  for (const o of current ?? []) {
    if (offerings.some((x) => x.level === o.level && x.semester === o.semester)) continue;
    check((await supabase.from("course_offerings").delete().match({ course_id: courseId, level: o.level, semester: o.semester })).error);
  }
}

export interface ContentGap {
  id: string;
  code: string;
  is_active: boolean;
  no_units: boolean;
  not_placed: boolean;
  topics_without_notes: number;
  drafts: number;
  no_topic: number;
  no_explanation: number;
  free_questions: number;
}
export const fetchContentGaps = () => call<ContentGap[]>("admin_content_gaps");

// ---------- Chapters ----------
export interface TopicRow {
  id: string;
  name: string;
  position: number;
  summary: string | null;
  questions: number;
}
export const fetchCourseTopics = (courseId: string) => call<TopicRow[]>("admin_course_topics", { p_course_id: courseId });
export const reorderTopics = (courseId: string, ids: string[]) =>
  call<void>("admin_reorder_topics", { p_course_id: courseId, p_topic_ids: ids });

// ---------- Questions ----------
export async function setQuestions(ids: string[], change: { status?: "draft" | "published"; is_free?: boolean }) {
  check((await supabase.from("questions").update(change).in("id", ids)).error);
}
export const importQuestions = (courseId: string, rows: unknown[]) =>
  call<{ added: number; skipped: number }>("admin_import_questions", { p_course_id: courseId, p_rows: rows });

// ---------- Reports ----------
export const REPORT_REASONS: Record<string, string> = {
  wrong_answer: "Wrong answer key",
  wrong_question: "Problem with question",
  typo: "Spelling or grammar",
  unclear: "Unclear wording",
  missing_info: "Missing information",
  maths_error: "Maths error",
  duplicate: "Duplicate",
  other: "Other",
};
export const REPORT_STATUS: Record<string, string> = {
  pending: "Pending",
  under_review: "Under review",
  resolved: "Resolved",
  dismissed: "Dismissed",
};
export interface ReportedQuestion {
  question_id: string;
  question_text: string;
  question_status: string;
  course_code: string;
  topic_name: string | null;
  reports: number;
  students: number;
  open: number;
  reasons: string[];
  oldest: string;
  latest: string;
  in_review: boolean;
}
export interface HistoryEvent {
  id: number;
  action: string;
  note: string | null;
  details: Record<string, unknown>;
  created_at: string;
  actor: string;
}
export interface ReportDetail {
  question: {
    id: string;
    course_id: string;
    topic_id: string | null;
    question_text: string;
    options: string[];
    correct_index: number;
    explanation: string | null;
    academic_session: string | null;
    semester: string | null;
    institution: string | null;
    is_free: boolean;
    status: "draft" | "published";
    created_at: string;
    course_code: string;
    topic_name: string | null;
  };
  students_answered: number;
  reports: { id: string; reason: string; details: string | null; status: string; created_at: string; student: string }[];
  events: HistoryEvent[];
}
export const fetchReports = (f: { status: string; reason: string; courseId: string; search: string; sort: string; limit: number; offset: number }) =>
  call<{ total: number; rows: ReportedQuestion[] }>("admin_list_question_reports", {
    p_status: f.status,
    p_reason: f.reason || null,
    p_course_id: f.courseId || null,
    p_search: f.search || null,
    p_sort: f.sort,
    p_limit: f.limit,
    p_offset: f.offset,
  });
export const fetchReportDetail = (id: string) => call<ReportDetail | null>("admin_question_report_detail", { p_question_id: id });
export const updateReports = (questionId: string, status: string | null, note: string, reportIds?: string[]) =>
  call<number>("admin_update_question_reports", {
    p_question_id: questionId,
    p_status: status,
    p_note: note || null,
    p_report_ids: reportIds ?? null,
  });

// ---------- Course requests ----------
export const REQUEST_STATUS: Record<string, string> = {
  pending: "Pending",
  under_review: "Under review",
  approved: "Approved",
  rejected: "Rejected",
  added: "Added",
};
export interface RequestGroup {
  id: string;
  code: string | null;
  title: string;
  status: string;
  course_id: string | null;
  created_at: string;
  students: number;
  levels: number[];
  semesters: Semester[];
  departments: string[];
  existing_course: string | null;
}
export interface RequestDetail extends Omit<RequestGroup, "students" | "levels" | "semesters" | "departments" | "existing_course"> {
  student_message: string | null;
  course: { id: string; code: string; is_active: boolean; topics: number; notes: number; questions: number } | null;
  same_code_course: string | null;
  requests: {
    id: string;
    code_entered: string | null;
    title: string;
    level: number;
    semester: Semester;
    department: string;
    details: string | null;
    created_at: string;
    student: string;
  }[];
  similar: { id: string; code: string | null; title: string }[];
  events: HistoryEvent[];
}
export const fetchRequests = (f: { status: string; search: string; department: string; level: string; semester: string; sort: string; limit: number; offset: number }) =>
  call<{ total: number; departments: string[]; rows: RequestGroup[] }>("admin_list_course_requests", {
    p_status: f.status,
    p_search: f.search || null,
    p_department: f.department || null,
    p_level: f.level ? Number(f.level) : null,
    p_semester: f.semester ? Number(f.semester) : null,
    p_sort: f.sort,
    p_limit: f.limit,
    p_offset: f.offset,
  });
export const fetchRequestDetail = (id: string) => call<RequestDetail | null>("admin_course_request_detail", { p_group_id: id });
export const updateRequest = (id: string, status: string | null, note: string, message: string) =>
  call<void>("admin_update_course_request", { p_group_id: id, p_status: status, p_note: note || null, p_student_message: message || null });
export const mergeRequests = (from: string, into: string) => call<void>("admin_merge_course_requests", { p_from: from, p_into: into });
export const createCourseFromRequest = (id: string, c: { code: string; name: string; level: number; semester: number; units: number | null }) =>
  call<string>("admin_create_course_from_request", {
    p_group_id: id,
    p_code: c.code,
    p_name: c.name,
    p_level: c.level,
    p_semester: c.semester,
    p_units: c.units,
  });
export const fetchInbox = () => call<{ reported_questions: number; course_requests: number }>("admin_inbox");

// ---------- Activity ----------
export interface ActivityRow {
  id: number;
  action: string;
  summary: string;
  details: Record<string, unknown>;
  created_at: string;
  actor: string;
}
export const fetchActivity = (action: string, limit: number, offset: number) =>
  call<{ total: number; rows: ActivityRow[] }>("admin_list_activity", { p_action: action || null, p_limit: limit, p_offset: offset });

// ---------- Students ----------
export interface UserRow {
  id: string;
  email: string | null;
  username: string | null;
  full_name: string | null;
  phone: string | null;
  student_id: string | null;
  faculty: string | null;
  department: string | null;
  academic_year: string | null;
  current_level: number | null;
  role: "student" | "super_admin";
  premium_expires_at: string | null;
  created_at: string;
}
export const searchUsers = (f: { search: string; filter: string; level: string; limit: number; offset: number }) =>
  call<{ total: number; rows: UserRow[] }>("admin_search_users", {
    p_search: f.search || null,
    p_filter: f.filter,
    p_level: f.level ? Number(f.level) : null,
    p_limit: f.limit,
    p_offset: f.offset,
  });
/** Adds days to whatever is left. Zero ends premium now. */
export const extendPremium = (userId: string, days: number, reason: string) =>
  call<string | null>("admin_extend_premium", { p_user_id: userId, p_days: days, p_reason: reason });
