export type Role = "student" | "super_admin";
export type Faculty = "Science" | "Management Sciences" | "Engineering";

export interface Profile {
  id: string;
  username: string | null;
  full_name: string | null;
  phone: string | null;
  dob: string | null;
  student_id: string | null;
  faculty: Faculty | null;
  department: string | null;
  academic_year: string | null;
  current_level: number | null;
  /** Starting year of the session the student last confirmed their level for. */
  level_confirmed_session: number | null;
  role: Role;
  premium_expires_at: string | null;
  created_at: string;
  updated_at: string;
}

/** 1 is First Semester, 2 is Second Semester. */
export type Semester = 1 | 2;

export interface AcademicSetup {
  levels: number[];
  active: { session_start: number; semester: Semester; starts_on: string | null; ends_on: string | null } | null;
  sessions: number[];
}

export interface Course {
  id: string;
  code: string;
  name: string;
  credit_units: number | null;
  mock_questions: number | null;
  mock_minutes: number | null;
  offerings: { level: number; semester: Semester }[];
  total_questions: number;
  available_questions: number;
  topics: number;
  topics_with_notes: number;
  topics_read: number;
  last_opened_at: string | null;
}

export interface Topic {
  id: string;
  name: string;
  position: number;
  /** Length of the study notes. 0 means there are none yet. */
  words: number;
  total_questions: number;
  available_questions: number;
  read_at: string | null;
  last_opened_at: string | null;
}

/** A question as it appears during a quiz: the server keeps the answer. */
export interface QuizQuestion {
  id: string;
  question_text: string;
  options: string[];
  topic_name: string | null;
}

/** A question after it has been answered. */
export interface ReviewQuestion extends QuizQuestion {
  explanation: string | null;
  correct_index: number;
  selected_index: number | null;
  is_correct: boolean;
  /** Changed by an admin since it was answered. */
  updated: boolean;
  saved: boolean;
}

export type QuizMode = "practice" | "chapter" | "revision" | "mock";

export interface AttemptRow {
  id: string;
  course_id: string;
  topic_id: string | null;
  mode: QuizMode | null;
  created_at: string;
  total_questions: number;
  correct_count: number | null;
  score_percent: number | null;
  seconds_taken: number | null;
  /** False when time ran out and nothing was sent. */
  done: boolean;
  course_code: string;
  course_name: string;
  topic_name: string | null;
}

export interface Attempt extends Omit<AttemptRow, "done"> {
  correct_count: number;
  score_percent: number;
  previous_percent: number | null;
  questions: ReviewQuestion[];
}

export interface PracticeSummary {
  courses: {
    course_id: string;
    course_code: string;
    course_name: string;
    attempts: number;
    average: number | null;
    best: number | null;
    last_at: string | null;
    mistakes: number;
    saved: number;
  }[];
  weak_topics: { topic_id: string; topic_name: string; course_id: string; course_code: string; answers: number; percent: number }[];
}

export type RevisionSource = "mistakes" | "saved";

export interface Submissions {
  reports: {
    id: string;
    question_text: string;
    course_code: string;
    reason: ReportReason;
    details: string | null;
    status: "pending" | "under_review" | "resolved" | "dismissed";
    created_at: string;
    unread: boolean;
  }[];
  requests: {
    id: string;
    title: string;
    code: string | null;
    level: number;
    semester: Semester;
    status: "pending" | "under_review" | "approved" | "rejected" | "added";
    message: string | null;
    course_code: string | null;
    created_at: string;
    unread: boolean;
  }[];
}

export type ReportReason =
  | "wrong_answer"
  | "wrong_question"
  | "typo"
  | "unclear"
  | "missing_info"
  | "maths_error"
  | "duplicate"
  | "other";
