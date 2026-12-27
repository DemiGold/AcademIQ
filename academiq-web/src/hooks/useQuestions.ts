import { useQuery } from "@tanstack/react-query";
import { fetchQuestions } from "../services/questionService";
import type { CourseWithStats } from "../services/courseService";
import { useAuthStore } from "../stores/authStore";

/**
 * Questions are a large download, so they are kept for a few minutes. They are
 * fetched again sooner when the course's question count changes, which keeps
 * the quiz in step with the number on the course card.
 */
export function useQuestions(course: CourseWithStats | undefined, topicId: string | null = null) {
  const userId = useAuthStore((s) => s.user?.id);
  const courseId = course?.id;
  return useQuery({
    queryKey: ["questions", userId, courseId, topicId, course?.available_questions],
    queryFn: () => fetchQuestions({ courseId: courseId!, topicId }),
    enabled: !!courseId,
    staleTime: 5 * 60 * 1000,
    // Keep showing the same course and topic while its newer list loads.
    placeholderData: (previous, query) =>
      query?.queryKey[1] === userId &&
      query?.queryKey[2] === courseId &&
      query?.queryKey[3] === topicId
        ? previous
        : undefined,
  });
}
