import { useAcademicPosition } from "../../hooks/queries";
import { semesterName } from "../../lib/utils";
import { useAuthStore } from "../../stores/authStore";

/** Shown in the top bar on phones, and above Home on larger screens. */
export function useGreeting() {
  const name = useAuthStore((s) => s.profile?.full_name);
  const { level, semester } = useAcademicPosition();
  return {
    title: `Hi ${name?.trim().split(/\s+/)[0] || "there"}`,
    subtitle: [level && `${level} Level`, semesterName(semester)].filter(Boolean).join(", "),
  };
}
