import { create } from "zustand";
import { loadOutbox, saveOutbox, type PendingQuiz } from "../lib/quizStorage";

interface OutboxState {
  ownerId: string | null;
  items: PendingQuiz[];
  loadFor: (userId: string | null) => void;
  /** Returns false if the phone could not store it. */
  add: (item: PendingQuiz) => boolean;
  remove: (id: string) => void;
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
    loadFor: (userId) => {
      if (get().ownerId === userId) return;
      set({ ownerId: userId, items: userId ? loadOutbox(userId) : [] });
    },
    add: (item) =>
      item.userId === get().ownerId &&
      change((items) => [...items.filter((i) => i.id !== item.id), item]),
    remove: (id) => void change((items) => items.filter((i) => i.id !== id)),
    setError: (id, error) =>
      void change((items) => items.map((i) => (i.id === id ? { ...i, error } : i))),
  };
});
