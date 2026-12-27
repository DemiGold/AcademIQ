import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchCoursesWithStats } from "./courseService";

type Reply = { data: unknown; error: { message: string } | null };
const server = vi.hoisted(() => ({ courses: {} as unknown, stats: {} as unknown }));
vi.mock("./supabase", () => ({
  supabase: {
    from: () => ({ select: () => ({ eq: () => ({ order: async () => server.courses }) }) }),
    rpc: async () => server.stats,
  },
}));

const reply = (data: unknown): Reply => ({ data, error: null });
const failed: Reply = { data: null, error: { message: "Failed to fetch" } };
const stat = (course_id: string, total_questions: number, available_questions: number) => ({
  course_id,
  total_questions,
  available_questions,
});

beforeEach(() => {
  server.courses = reply([{ id: "gst", code: "GST102" }, { id: "acc", code: "ACC101" }]);
});

describe("question counts on the course list", () => {
  it("shows the server's counts, including a real zero", async () => {
    server.stats = reply([stat("gst", 750, 150), stat("acc", 0, 0)]);
    expect(await fetchCoursesWithStats()).toMatchObject([
      { code: "GST102", total_questions: 750, available_questions: 150 },
      { code: "ACC101", total_questions: 0, available_questions: 0 },
    ]);
  });

  // The original bug: the server left out ACC101, and the app showed "0 questions".
  it("never turns a missing count into zero", async () => {
    server.stats = reply([stat("gst", 750, 150)]);
    const acc = (await fetchCoursesWithStats())[1];
    expect(acc).toMatchObject({ total_questions: null, available_questions: null });
  });

  it("fails, instead of showing zeros, when the counts can't be loaded", async () => {
    server.stats = failed;
    await expect(fetchCoursesWithStats()).rejects.toThrow("Failed to fetch");
  });
});
