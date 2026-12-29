import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../stores/authStore";

const KEY = "academiq-admin-last-active";
const EVENTS = ["mousedown", "keydown", "scroll", "touchstart"];

/**
 * Logs out after a quiet spell. The time is kept in the browser, so closing the
 * tab or putting the computer to sleep doesn't restart the clock.
 */
export function useIdleTimeout(minutes: number) {
  const session = useAuthStore((s) => s.session);
  const signOut = useAuthStore((s) => s.signOut);
  const navigate = useNavigate();
  const active = !!session;

  useEffect(() => {
    if (!active) return;
    let last = 0;
    const touch = () => {
      if (Date.now() - last < 10_000) return;
      last = Date.now();
      localStorage.setItem(KEY, String(last));
    };
    const check = () => {
      const seen = Number(localStorage.getItem(KEY));
      if (!seen || Date.now() - seen < minutes * 60_000) return false;
      localStorage.removeItem(KEY);
      void signOut().then(() => navigate("/login", { replace: true }));
      return true;
    };
    if (check()) return;
    touch();
    const timer = setInterval(check, 30_000);
    document.addEventListener("visibilitychange", check);
    EVENTS.forEach((e) => window.addEventListener(e, touch, { passive: true, capture: true }));
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      EVENTS.forEach((e) => window.removeEventListener(e, touch, { capture: true }));
    };
  }, [active, minutes, navigate, signOut]);
}

/** A new login always starts a fresh clock. */
export const resetIdleClock = () => localStorage.removeItem(KEY);
