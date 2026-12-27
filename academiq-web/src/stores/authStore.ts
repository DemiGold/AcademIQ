import { create } from "zustand";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "../services/supabase";
import type { Profile } from "../lib/types";
import { useQuizStore } from "./quizStore";
import { useOutboxStore } from "./outboxStore";

let authUnsubscribe: (() => void) | null = null;

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  initialized: boolean;
  loading: boolean;
  profileLoading: boolean;
  /** The last profile request failed. `profile` keeps its last known value. */
  profileError: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  initialize: () => Promise<void>;
}

/**
 * One place for every login, logout and token refresh, so an account's saved
 * quiz is ready before any page renders, and never shows for someone else.
 */
function applySession(session: Session | null) {
  const user = session?.user ?? null;
  useQuizStore.getState().loadFor(user?.id ?? null);
  useOutboxStore.getState().loadFor(user?.id ?? null);
  if (user?.id === useAuthStore.getState().user?.id) {
    useAuthStore.setState({ session, user });
  } else {
    useAuthStore.setState({
      session,
      user,
      profile: null,
      profileLoading: false,
      profileError: false,
    });
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  user: null,
  profile: null,
  initialized: false,
  loading: false,
  profileLoading: false,
  profileError: false,

  refreshProfile: async () => {
    const user = get().user;
    if (!user) {
      set({ profile: null, profileLoading: false });
      return;
    }
    set({ profileLoading: true });
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single()
      .retry(true);
    if (get().user?.id !== user.id) return; // someone else logged in meanwhile
    if (error) {
      // Keep the last known profile: a dropped connection must not turn a
      // premium student into a free one.
      console.error("Profile fetch error:", error.message);
      set({ profileLoading: false, profileError: true });
      return;
    }
    set({ profile: data as Profile, profileLoading: false, profileError: false });
  },

  signOut: async () => {
    await supabase.auth.signOut();
    applySession(null);
  },

  initialize: async () => {
    set({ loading: true });
    try {
      const { data: { session } } = await supabase.auth.getSession();
      applySession(session);
      if (session?.user) await get().refreshProfile();
    } finally {
      set({ initialized: true, loading: false });
    }

    if (!authUnsubscribe) {
      const { data: { subscription } } = supabase.auth.onAuthStateChange(
        (_event, session) => {
          applySession(session);
          if (session?.user) setTimeout(() => get().refreshProfile(), 0);
        }
      );
      authUnsubscribe = () => subscription.unsubscribe();
    }
  },
}));
