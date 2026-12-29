import { create } from "zustand";
import { loadOutbox, saveOutbox, type PendingQuiz } from "../lib/quizStorage";

interface OutboxState {
  ownerId: string | null;
  items: PendingQuiz[];
  /** Results of quizzes sent since the app was opened: quiz ID to attempt ID. */
  sent: Record<string, string>;
  loadFor: (userId: string | null) => void;
  /** Returns false if the phone could not store it. */
  add: (item: PendingQuiz) => boolean;
  remove: (id: string) => void;
  markSent: (id: string, attemptId: string) => void;
  setError: (id: string, error: string | undefined) => void;
}

export const useOutboxStore = create<OutboxState>()((set, get) => {
  // Always start from what is on the phone: another tab may have changed it.
  const change = (fn: (items: PendingQuiz[]) => PendingQuiz[]): boolean => {
    const { ownerId } = get();
    if (!ownerId) return false;
    const next = fn(loadOutbox(ownerId));
    const saved = saveOutbox(ownerId, next);
    set({ items: saved ? next : loadOutbox(ownerId) });
    return saved;
  };

  return {
    ownerId: null,
    items: [],
    sent: {},
    loadFor: (userId) => {
      if (get().ownerId === userId) return;
      set({ ownerId: userId, items: userId ? loadOutbox(userId) : [], sent: {} });
    },
    add: (item) =>
      item.userId === get().ownerId &&
      change((items) => [...items.filter((i) => i.id !== item.id), item]),
    remove: (id) => void change((items) => items.filter((i) => i.id !== id)),
    markSent: (id, attemptId) => {
      set({ sent: { ...get().sent, [id]: attemptId } });
      change((items) => items.filter((i) => i.id !== id));
    },
    setError: (id, error) =>
      void change((items) => items.map((i) => (i.id === id ? { ...i, error } : i))),
  };
});
