import { beforeEach, describe, expect, it, vi } from "vitest";
import { storage } from "../test/setup";
import type { PendingQuiz } from "../lib/quizStorage";
import { useOutboxStore } from "../stores/outboxStore";
import { isRejection } from "./examService";
import { sendQuiz, sendWaitingQuizzes } from "./quizSync";

type Reply = { data: string | null; error: { code?: string; message: string } | null };
const server = vi.hoisted(() => ({
  calls: [] as { fn: string; id?: string; args: Record<string, unknown> }[],
  reply: (): unknown => ({ data: "attempt", error: null }),
}));
vi.mock("./supabase", () => ({
  supabase: {
    rpc: (fn: string, args: Record<string, string>) => ({
      abortSignal: async () => {
        server.calls.push({ fn, id: args.p_quiz_id ?? args.p_client_uuid, args });
        return server.reply();
      },
    }),
  },
}));

const offline: Reply = { data: null, error: { code: "", message: "TypeError: Failed to fetch" } };
const refused: Reply = { data: null, error: { code: "P0001", message: "No valid answers submitted" } };
const item = (id: string, userId = "ada"): PendingQuiz => ({
  id,
  userId,
  courseId: "c1",
  courseCode: "MTH101",
  title: "Maths",
  answers: { q1: 0 },
  savedAt: 0,
});
const outbox = () => useOutboxStore.getState();
const ids = () => outbox().items.map((i) => i.id);

beforeEach(() => {
  server.calls = [];
  server.reply = () => ({ data: "attempt", error: null });
  useOutboxStore.setState({ ...useOutboxStore.getInitialState() }, true);
  outbox().loadFor("ada");
});

describe("sending finished quizzes", () => {
  it("keeps a quiz until the server confirms it, using the same ID each time", async () => {
    outbox().add(item("a"));
    server.reply = () => offline;
    expect(await sendQuiz(item("a"))).toEqual({ status: "waiting" });
    expect(ids()).toEqual(["a"]);
    server.reply = () => ({ data: "attempt", error: null });
    await sendWaitingQuizzes();
    expect(ids()).toEqual([]);
    expect(server.calls.map((c) => c.id)).toEqual(["a", "a"]);
  });

  it("remembers the result, so a waiting page can open it", async () => {
    outbox().add(item("a"));
    await sendWaitingQuizzes();
    expect(outbox().sent).toEqual({ a: "attempt" });
  });

  it("sends a quiz saved by version 1 the way version 1 did", async () => {
    outbox().add({ ...item("a"), answers: [{ question_id: "q1", selected_index: 0 }] });
    await sendWaitingQuizzes();
    expect(server.calls).toMatchObject([
      { fn: "submit_attempt", args: { p_client_uuid: "a", p_answers: [{ question_id: "q1", selected_index: 0 }] } },
    ]);
  });

  it("survives closing the app", () => {
    outbox().add(item("a"));
    useOutboxStore.setState({ ownerId: null, items: [], sent: {} });
    outbox().loadFor("ada");
    expect(ids()).toEqual(["a"]);
  });

  it("does not send the same quiz twice at once", async () => {
    outbox().add(item("a"));
    await Promise.all([sendQuiz(item("a")), sendQuiz(item("a")), sendWaitingQuizzes()]);
    expect(server.calls).toHaveLength(1);
  });

  it("stops retrying a quiz the server refuses, but keeps it and sends the rest", async () => {
    outbox().add(item("a"));
    outbox().add(item("b"));
    let first = true;
    server.reply = () => {
      if (!first) return { data: "attempt", error: null };
      first = false;
      return refused;
    };
    await sendWaitingQuizzes();
    expect(outbox().items).toMatchObject([{ id: "a", error: "No valid answers submitted" }]);
    await sendWaitingQuizzes();
    expect(server.calls).toHaveLength(2);
  });

  it("never sends one student's quiz while another is logged in", async () => {
    outbox().add(item("a"));
    outbox().loadFor("bola");
    expect(await sendQuiz(item("a"))).toEqual({ status: "waiting" });
    await sendWaitingQuizzes();
    expect(server.calls).toHaveLength(0);
    outbox().loadFor("ada");
    expect(ids()).toEqual(["a"]);
  });

  it("says so when the phone cannot store the quiz", () => {
    storage.full = true;
    expect(outbox().add(item("a"))).toBe(false);
  });

  it("gives up waiting on a connection that hangs", async () => {
    vi.useFakeTimers();
    server.reply = () => new Promise(() => {});
    const sending = sendQuiz(item("a"));
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await sending).toEqual({ status: "waiting" });
    vi.useRealTimers();
  });
});

describe("isRejection", () => {
  it.each([
    ["P0001", "Invalid or oversized answers payload", true],
    ["P0001", "Not signed in", false],
    ["23503", "foreign key", true],
    ["22P02", "invalid uuid", true],
    ["23505", "duplicate key", false],
    ["57014", "statement timeout", false],
    ["42501", "permission denied", false],
    ["PGRST303", "JWT expired", false],
    ["", "Failed to fetch", false],
  ])("%s %s: %s", (code, message, expected) => {
    expect(isRejection({ code, message })).toBe(expected);
  });
});
