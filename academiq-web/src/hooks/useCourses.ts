import { useQuery } from "@tanstack/react-query";
import { fetchCoursesWithStats } from "../services/courseService";
import { useAuthStore } from "../stores/authStore";

export function useCourses() {
  // Courses and counts depend on who is asking, so each account has its own copy.
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({
    queryKey: ["student-courses", userId],
    queryFn: fetchCoursesWithStats,
    // Small request. Checked again whenever a page opens or the student comes
    // back to the app, so new questions show up without logging out.
    staleTime: 0,
  });
}
