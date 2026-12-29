import type { QuizMode } from "../../lib/types";

const NAMES: Record<QuizMode, string> = {
  practice: "Practice quiz",
  chapter: "Chapter quiz",
  revision: "Revision quiz",
  mock: "Mock exam",
};
export const modeName = (mode: QuizMode | null) => (mode ? NAMES[mode] : "Practice quiz");
