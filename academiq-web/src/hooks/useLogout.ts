import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "../stores/authStore";
import { useOutboxStore } from "../stores/outboxStore";
import { useQuizStore } from "../stores/quizStore";

/**
 * `unsaved` explains what is still on this phone, or is null when there is nothing.
 * Logging out keeps it: it comes back when the same student logs in here again.
 */
export function useLogout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const signOut = useAuthStore((s) => s.signOut);
  const waiting = useOutboxStore((s) => s.items.length);
  const unfinished = useQuizStore((s) => !!s.sessionId && Object.keys(s.answers).length > 0);

  const unsaved =
    waiting > 0
      ? "You have a finished quiz that hasn't been sent yet. It stays on this phone and will be sent when you log in here again."
      : unfinished
      ? "You have an unfinished quiz. It stays on this phone, but its timer keeps running while you're logged out."
      : null;

  const logout = async () => {
    await signOut();
    queryClient.clear();
    navigate("/login", { replace: true });
  };

  return { logout, unsaved };
}
