import { NavLink, Outlet, useNavigate, Navigate } from "react-router-dom";
import { Suspense, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarDays,
  Flag,
  GraduationCap,
  HelpCircle,
  Key,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquarePlus,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useAuthStore } from "../../stores/authStore";
import { useIsAdmin } from "../../hooks/useIsAdmin";
import { useIdleTimeout } from "../../hooks/useIdleTimeout";
import LoadError from "../ui/LoadError";
import CodePage from "../../features/auth/CodePage";
import { needsCode } from "../../services/mfa";
import { fetchInbox } from "../../services/platformService";

const NAV_SECTIONS = [
  {
    label: "Main",
    items: [
      { to: "/overview", label: "Overview", icon: LayoutDashboard },
      { to: "/attempts", label: "Attempts", icon: BarChart3 },
    ],
  },
  {
    label: "Content",
    items: [
      { to: "/academics", label: "Academics", icon: CalendarDays },
      { to: "/courses", label: "Courses", icon: BookOpen },
      { to: "/questions", label: "Questions", icon: HelpCircle },
      { to: "/reports", label: "Question reports", icon: Flag },
      { to: "/requests", label: "Course requests", icon: MessageSquarePlus },
    ],
  },
  {
    label: "Business",
    items: [
      { to: "/tokens", label: "Tokens", icon: Key },
      { to: "/users", label: "Students", icon: Users },
    ],
  },
  {
    label: "System",
    items: [
      { to: "/activity", label: "Activity", icon: Activity },
      { to: "/security", label: "Security", icon: ShieldCheck },
    ],
  },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const profile = useAuthStore((s) => s.profile);
  const signOut = useAuthStore((s) => s.signOut);
  const isAdmin = useIsAdmin();
  const initialized = useAuthStore((s) => s.initialized);
  const loading = useAuthStore((s) => s.loading);
  const profileLoading = useAuthStore((s) => s.profileLoading);
  const session = useAuthStore((s) => s.session);
  const profileError = useAuthStore((s) => s.profileError);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);

  useIdleTimeout(30);
  const [menuOpen, setMenuOpen] = useState(false);
  const code = useQuery({ queryKey: ["needs-code", session?.user.id], queryFn: needsCode, enabled: !!session && isAdmin, staleTime: Infinity });
  const inbox = useQuery({ queryKey: ["inbox"], queryFn: fetchInbox, enabled: code.data === false, refetchInterval: 5 * 60_000 });
  const waiting: Record<string, number | undefined> = {
    "/reports": inbox.data?.reported_questions,
    "/requests": inbox.data?.course_requests,
  };

  // Gate: wait for auth + profile to settle before deciding
  if (!initialized || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-primary">
        <div className="text-text-secondary">Loading…</div>
      </div>
    );
  }

  if (!session) return <Navigate to="/login" replace />;

  if (!profile && profileError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-primary">
        <LoadError
          what="your account"
          onRetry={() => void refreshProfile()}
          retrying={profileLoading}
        />
      </div>
    );
  }

  // Only the first load may replace the page. The profile is also refreshed each
  // time the browser tab is reopened, and that must not wipe open forms.
  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-primary">
        <div className="text-text-secondary">Loading profile…</div>
      </div>
    );
  }

  if (!isAdmin) return <Navigate to="/login" replace />;

  const handleLogout = async () => {
    await signOut();
    queryClient.clear();
    navigate("/login", { replace: true });
  };

  if (code.data === undefined) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-primary">
        {code.isError ? (
          <LoadError what="your login" onRetry={() => void code.refetch()} retrying={code.isFetching} />
        ) : (
          <div className="text-text-secondary">Loading…</div>
        )}
      </div>
    );
  }
  if (code.data) {
    return (
      <CodePage
        onDone={() => queryClient.setQueryData(["needs-code", session.user.id], false)}
        onLogout={() => void handleLogout()}
      />
    );
  }

  const displayName = profile.username ?? "Admin";

  return (
    <div className="flex h-screen bg-bg-primary">
      {menuOpen && <div className="fixed inset-0 !m-0 z-30 bg-black/40 lg:hidden" onClick={() => setMenuOpen(false)} />}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-bg-border flex flex-col shrink-0 transition-transform lg:static lg:translate-x-0 ${
          menuOpen ? "" : "-translate-x-full invisible lg:visible"
        }`}
      >
        <div className="h-14 flex items-center gap-2.5 px-5 border-b border-bg-border">
          <GraduationCap size={20} className="text-brand-primary" />
          <span className="text-sm font-bold text-text-primary">AcademIQ Admin</span>
        </div>
        <nav className="flex-1 overflow-y-auto py-4 px-3" aria-label="Main">
          {NAV_SECTIONS.map((section) => (
            <div key={section.label} className="mb-5">
              <div className="px-3 mb-1 text-xs font-semibold text-text-secondary">{section.label}</div>
              {section.items.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                      isActive ? "bg-brand-primary/10 text-brand-primary" : "text-text-secondary hover:bg-bg-primary hover:text-text-primary"
                    }`
                  }
                >
                  <Icon size={18} />
                  <span className="flex-1">{label}</span>
                  {!!waiting[to] && (
                    <span className="min-w-[20px] px-1.5 rounded-full bg-brand-danger text-white text-xs font-bold text-center" aria-label={`${waiting[to]} waiting`}>
                      {waiting[to]}
                    </span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-bg-border p-3 flex items-center gap-2">
          <span className="flex-1 min-w-0 px-2 text-sm font-semibold text-text-primary truncate">{displayName}</span>
          <button onClick={handleLogout} className="p-2.5 rounded-lg hover:bg-red-50 text-text-secondary hover:text-red-600 transition" aria-label="Log out">
            <LogOut size={18} />
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="lg:hidden h-14 bg-white border-b border-bg-border flex items-center gap-3 px-4 shrink-0">
          <button onClick={() => setMenuOpen(true)} className="p-2 -ml-2 rounded-lg hover:bg-bg-tertiary" aria-label="Open menu" aria-expanded={menuOpen}>
            <Menu size={20} />
          </button>
          <span className="text-sm font-bold text-text-primary">AcademIQ Admin</span>
        </header>
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-7xl mx-auto">
            <Suspense fallback={<p className="text-sm text-text-secondary">Loading…</p>}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
