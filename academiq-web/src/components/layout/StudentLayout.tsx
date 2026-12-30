import { useState } from "react";
import { Outlet, Link, Navigate, useLocation } from "react-router-dom";
import { GraduationCap, Home, BookOpen, Calculator, User, LogOut } from "lucide-react";
import { useAuthStore } from "../../stores/authStore";
import { useAcademicSetup, useSubmissions } from "../../hooks/queries";
import LevelSheet from "../../features/profile/LevelSheet";
import { useLogout } from "../../hooks/useLogout";
import QuizRecoveryBanner from "../../features/quiz/components/QuizRecoveryBanner";
import ConfirmDialog from "../ui/ConfirmDialog";
import ErrorState from "../ui/ErrorState";
import ThemeToggle from "../ui/ThemeToggle";
import { useGreeting } from "../../features/home/useGreeting";
import { classNames, isPremium } from "../../lib/utils";

const NAV_ITEMS = [
  // Revision and results are opened from Home, so they belong to its tab.
  { to: "/dashboard", label: "Home", icon: Home, also: ["/revise", "/attempts"] },
  { to: "/courses", label: "Courses", icon: BookOpen },
  { to: "/gpa", label: "GPA", icon: Calculator },
  { to: "/profile", label: "Profile", icon: User },
];

const within = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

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
  const { pathname } = useLocation();
  const greeting = useGreeting();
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
  const onHome = pathname === "/dashboard";
  const tabs = NAV_ITEMS.map((item) => ({
    ...item,
    active: [item.to, ...(item.also ?? [])].some((base) => within(pathname, base)),
  }));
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
          {onHome && (
            <div className="md:hidden min-w-0" aria-hidden="true">
              <div className="text-lg font-bold text-text-primary leading-6 truncate">{greeting.title}</div>
              <div className="text-xs text-text-secondary truncate">{greeting.subtitle}</div>
            </div>
          )}
          <Link to="/dashboard" className={classNames("items-center gap-2 shrink-0", onHome ? "hidden md:flex" : "flex")}>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-gradient-to-br from-brand-primary to-brand-secondary flex items-center justify-center shadow-sm">
              <GraduationCap size={16} className="text-white" />
            </div>
            <span className="text-sm sm:text-base font-bold text-text-primary">
              AcademIQ
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {tabs.map(({ to, label, icon: Icon, active }) => (
              <Link
                key={to}
                to={to}
                aria-current={active ? "page" : undefined}
                className={classNames(
                  "flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition",
                  active
                    ? "bg-brand-primary/10 text-brand-primary"
                    : "text-text-secondary hover:text-text-primary hover:bg-bg-tertiary"
                )}
              >
                <Icon size={16} />
                {label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            {premium && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-brand-success/10 text-brand-success text-xs font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-brand-success" />
                Premium
              </span>
            )}
            <ThemeToggle />
            <button
              onClick={handleLogout}
              className="hidden md:flex w-10 h-10 items-center justify-center rounded-full border border-bg-border bg-bg-secondary text-text-secondary hover:text-brand-danger hover:border-brand-danger/40 transition"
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
          {tabs.map(({ to, label, icon: Icon, active }) => (
            <Link
              key={to}
              to={to}
              aria-current={active ? "page" : undefined}
              className={classNames(
                "flex flex-col items-center justify-center gap-0.5 h-full text-xs font-semibold transition flex-1 min-w-0",
                active ? "text-brand-primary" : "text-text-muted"
              )}
            >
              <span
                className={classNames(
                  "relative flex items-center justify-center w-14 h-8 rounded-full transition",
                  active && "bg-brand-primary/15"
                )}
              >
                <Icon size={20} />
                {to === "/profile" && hasUpdates && (
                  <span className="absolute top-1 right-3.5 w-2 h-2 rounded-full bg-brand-danger" role="img" aria-label="New updates" />
                )}
              </span>
              {label}
            </Link>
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
