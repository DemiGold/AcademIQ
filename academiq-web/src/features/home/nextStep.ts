import type { Course, PracticeSummary } from "../../lib/types";
import { chapterName, plural } from "../../lib/utils";

export interface NextStep {
  to: string;
  label: string;
  title: string;
  detail: string;
  action: string;
  progress?: { value: number; total: number };
}

/**
 * The one thing Home suggests doing next. `practice` is undefined when it
 * couldn't be loaded, so nothing is claimed about earlier quizzes.
 */
export function nextStep(courses: Course[], mine: Course[], practice: PracticeSummary | undefined, premium: boolean): NextStep | null {
  // Only premium students can open the notes.
  const reading = premium
    ? courses
        .filter((c) => c.last_opened_at && c.topics_read < c.topics)
        .sort((a, b) => b.last_opened_at!.localeCompare(a.last_opened_at!))[0]
    : undefined;
  if (reading) {
    return {
      to: `/courses/${reading.code}/study`,
      label: "Continue reading",
      title: reading.code,
      detail: `${reading.topics_read} of ${plural(reading.topics, "chapter")} read`,
      action: "Continue",
      progress: { value: reading.topics_read, total: reading.topics },
    };
  }

  const mistakes = practice?.courses.reduce((n, c) => n + c.mistakes, 0) ?? 0;
  if (mistakes > 0) {
    return {
      to: "/revise?tab=mistakes",
      label: "Revise",
      title: `${plural(mistakes, "question")} to get right`,
      detail: "Questions you missed in earlier quizzes",
      action: "Revise mistakes",
    };
  }

  const weak = practice?.weak_topics[0];
  if (weak) {
    return {
      to: `/courses/${weak.course_code}?tab=practice&topic=${weak.topic_id}`,
      label: `Practise ${weak.course_code}`,
      title: chapterName(weak.topic_name),
      detail: `Your weakest chapter so far, ${weak.percent}% correct`,
      action: "Practise chapter",
    };
  }

  const course = mine.find((c) => c.available_questions > 0);
  if (!course) return null;
  const first = !!practice && practice.courses.every((c) => c.attempts === 0);
  return {
    to: `/courses/${course.code}?tab=practice`,
    label: first ? "Start here" : "Practise",
    title: first ? "Take your first quiz" : `Practise ${course.code}`,
    detail: first ? `Try ten questions from ${course.code}` : course.name,
    action: first ? "Choose questions" : "Start practising",
  };
}

/** Average over every quiz taken, not an average of the course averages. */
export function quizAverage(practice: PracticeSummary): number | null {
  const taken = practice.courses.filter((c) => c.attempts > 0 && c.average !== null);
  const quizzes = taken.reduce((n, c) => n + c.attempts, 0);
  return quizzes ? Math.round(taken.reduce((n, c) => n + c.average! * c.attempts, 0) / quizzes) : null;
}
