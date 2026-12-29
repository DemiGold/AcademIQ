import type { ReportReason, Submissions } from "../../lib/types";

export const REPORT_REASONS: Record<ReportReason, string> = {
  wrong_answer: "Wrong answer marked correct",
  wrong_question: "Problem with the question",
  typo: "Spelling or grammar",
  unclear: "Unclear wording",
  missing_info: "Something is missing",
  maths_error: "Maths error",
  duplicate: "Repeated question",
  other: "Something else",
};

type Tone = "neutral" | "good" | "bad";
export const REPORT_STATUS: Record<Submissions["reports"][number]["status"], [string, Tone]> = {
  pending: ["Received", "neutral"],
  under_review: ["Being checked", "neutral"],
  resolved: ["Fixed", "good"],
  dismissed: ["Reviewed, no change needed", "neutral"],
};
export const REQUEST_STATUS: Record<Submissions["requests"][number]["status"], [string, Tone]> = {
  pending: ["Received", "neutral"],
  under_review: ["Being reviewed", "neutral"],
  approved: ["Planned, not available yet", "neutral"],
  rejected: ["Not being added", "bad"],
  added: ["Available", "good"],
};
