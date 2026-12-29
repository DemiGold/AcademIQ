import { useState } from "react";
import { Outlet, Link, NavLink, Navigate } from "react-router-dom";
import { GraduationCap, Home, BookOpen, Calculator, RefreshCcw, User, LogOut } from "lucide-react";
import { useAuthStore } from "../../stores/authStore";
import { useAcademicSetup, useSubmissions } from "../../hooks/queries";
import LevelSheet from "../../features/profile/LevelSheet";
import { useLogout } from "../../hooks/useLogout";
import QuizRecoveryBanner from "../../features/quiz/components/QuizRecoveryBanner";
import ConfirmDialog from "../ui/ConfirmDialog";
import ErrorState from "../ui/ErrorState";
import ThemeToggle from "../ui/ThemeToggle";
import { isPremium } from "../../lib/utils";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Home", icon: Home },
  { to: "/courses", label: "Courses", icon: BookOpen },
  { to: "/revise", label: "Revise", icon: RefreshCcw },
  { to: "/gpa", label: "GPA", icon: Calculator },
  { to: "/profile", label: "Profile", icon: User },
];

export default function StudentLayout() {
  const session = useAuthStore((s) => s.session);
  const profile = useAuthStore((s) => s.profile);
  const initialized = useAuthStore((s) => s.initialized);
  const profileLoading = useAuthStore((s) => s.profileLoading);
  const profileError = useAuthStore((s) => s.profileError);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const { logout, unsaved } = useLogout();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const { data: setup } = useAcademicSetup();
  const { data: submissions } = useSubmissions();
  const [levelAsked, setLevelAsked] = useState(false);

  if (!initialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-primary">
        <div className="text-text-secondary">Loading…</div>
      </div>
    );
  }

  if (!session) return <Navigate to="/login" replace />;

  // Without a profile we can't tell free from premium, so don't guess.
  if (!profile && profileError) {
    return (
      <div className="min-h-screen bg-bg-primary px-4 py-10">
        <div className="max-w-md mx-auto">
          <QuizRecoveryBanner />
          <ErrorState
            what="your account"
            onRetry={() => void refreshProfile()}
            retrying={profileLoading}
          />
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-primary">
        <div className="text-text-secondary">Loading profile…</div>
      </div>
    );
  }

  const handleLogout = () => {
    if (unsaved) setConfirmLogout(true);
    else void logout();
  };

  const premium = isPremium(profile);
  const hasUpdates = !!submissions && [...submissions.reports, ...submissions.requests].some((x) => x.unread);
  // Once per session, students confirm their level. Closing it asks again next visit.
  const askLevel =
    !levelAsked &&
    profile.role === "student" &&
    !!setup?.active &&
    profile.level_confirmed_session !== setup.active.session_start;

  return (
    <div className="min-h-screen bg-bg-primary flex flex-col">
      <header className="sticky top-0 z-30 border-b border-bg-border bg-bg-secondary/90 backdrop-blur-md pt-safe">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
          <Link to="/dashboard" className="flex items-center gap-2 shrink-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-gradient-to-br from-brand-primary to-brand-secondary flex items-center justify-center shadow-sm">
              <GraduationCap size={16} className="text-white" />
            </div>
            <span className="text-sm sm:text-base font-bold text-text-primary">
              AcademIQ
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition ${
                    isActive
                      ? "bg-brand-primary/10 text-brand-primary"
                      : "text-text-secondary hover:text-text-primary hover:bg-bg-tertiary"
                  }`
                }
              >
                <Icon size={16} />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            {premium && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-brand-success/10 text-brand-success text-xs font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-brand-success" />
                Premium
              </span>
            )}
            <ThemeToggle />
            <button
              onClick={handleLogout}
              className="w-10 h-10 flex items-center justify-center rounded-full border border-bg-border bg-bg-secondary text-text-secondary hover:text-brand-danger hover:border-brand-danger/40 transition"
              aria-label="Log out"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 pb-20 md:pb-0">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8">
          <QuizRecoveryBanner />
          <Outlet />
        </div>
      </main>

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-bg-border bg-bg-secondary/95 backdrop-blur-md pb-safe">
        <div className="flex items-center justify-around h-16">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 px-1 py-2 rounded-lg text-xs font-semibold transition flex-1 min-w-0 ${
                  isActive ? "text-brand-primary" : "text-text-muted"
                }`
              }
            >
              <span className="relative">
                <Icon size={20} />
                {to === "/profile" && hasUpdates && (
                  <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-brand-danger" aria-label="New updates" />
                )}
              </span>
              {label}
            </NavLink>
          ))}
        </div>
      </nav>

      {askLevel && <LevelSheet confirming onClose={() => setLevelAsked(true)} />}

      <ConfirmDialog
        open={confirmLogout}
        title="Log out?"
        message={unsaved ?? ""}
        confirmLabel="Log out"
        cancelLabel="Stay logged in"
        onConfirm={() => {
          setConfirmLogout(false);
          void logout();
        }}
        onCancel={() => setConfirmLogout(false)}
      />
    </div>
  );
}
