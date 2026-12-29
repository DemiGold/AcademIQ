import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useAuthStore } from "../stores/authStore";
import * as api from "../services/api";
import type { AttemptFilters } from "../services/api";
import type { RevisionSource, Semester } from "../lib/types";

// Everything a student sees depends on who they are, so keys start with the
// account. `mine` is also what gets refreshed after a quiz or a new token.
export const mine = (...parts: unknown[]) => ["me", useAuthStore.getState().user?.id, ...parts];
const useMine = (...parts: unknown[]) => ["me", useAuthStore((s) => s.user?.id), ...parts];

export const useAcademicSetup = () =>
  useQuery({ queryKey: ["academic-setup"], queryFn: api.fetchAcademicSetup, staleTime: 10 * 60_000 });

/** Small, and checked again whenever a page opens, so new content shows up at once. */
export const useCourses = () => useQuery({ queryKey: useMine("courses"), queryFn: api.fetchCourses, staleTime: 0 });

export function useCourse(code: string | undefined) {
  const query = useCourses();
  return { ...query, course: query.data?.find((c) => c.code === code) };
}

export const useTopics = (courseId: string | undefined) =>
  useQuery({
    queryKey: useMine("topics", courseId),
    queryFn: () => api.fetchTopics(courseId!),
    enabled: !!courseId,
    staleTime: 0,
  });

export const useNotes = (topicId: string | undefined, allowed: boolean) =>
  useQuery({
    queryKey: useMine("notes", topicId),
    queryFn: () => api.fetchNotes(topicId!),
    enabled: !!topicId && allowed,
    staleTime: 10 * 60_000,
  });

export const useRecentAttempts = (limit: number) =>
  useQuery({ queryKey: useMine("attempts", "recent", limit), queryFn: () => api.fetchAttempts({}, limit), staleTime: 0 });

const PAGE = 20;
export const useAttemptHistory = (filters: AttemptFilters) =>
  useInfiniteQuery({
    queryKey: useMine("attempts", "all", filters),
    queryFn: ({ pageParam }) => api.fetchAttempts(filters, PAGE, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.rows.length, 0);
      return loaded < last.total ? loaded : undefined;
    },
  });

export const useAttempt = (id: string | undefined) =>
  useQuery({ queryKey: useMine("attempt", id), queryFn: () => api.fetchAttempt(id!), enabled: !!id });

export const usePracticeSummary = () =>
  useQuery({ queryKey: useMine("practice"), queryFn: api.fetchPracticeSummary, staleTime: 0 });

export const useRevisionQuestions = (source: RevisionSource, courseId: string | undefined) =>
  useQuery({
    queryKey: useMine("revision", source, courseId),
    queryFn: () => api.fetchRevisionQuestions(source, courseId!),
    enabled: !!courseId,
    staleTime: 0,
  });

export const useSemesters = () => useQuery({ queryKey: useMine("semesters"), queryFn: api.fetchSemesters });
export const useSubmissions = () =>
  useQuery({ queryKey: useMine("submissions"), queryFn: api.fetchSubmissions, staleTime: 60_000 });

/** The student's level and semester, falling back to sensible values while loading. */
export function useAcademicPosition() {
  const profile = useAuthStore((s) => s.profile);
  const { data: setup } = useAcademicSetup();
  const level = profile?.current_level ?? null;
  return {
    setup,
    level,
    /** False for admins, and for levels that are not open yet: they see every offering. */
    levelOpen: !!setup && level !== null && setup.levels.includes(level),
    semester: (setup?.active?.semester ?? 1) as Semester,
    session: setup?.active?.session_start ?? null,
  };
}
