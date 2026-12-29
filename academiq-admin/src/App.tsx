import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuthStore } from "./stores/authStore";
import { useIsAdmin } from "./hooks/useIsAdmin";
import AdminLayout from "./components/layout/AdminLayout";
import Login from "./pages/Login";
import { lazyPage } from "./lib/lazyPage";

const Overview = lazyPage(() => import("./pages/Overview"));
const Attempts = lazyPage(() => import("./pages/Attempts"));
const Academics = lazyPage(() => import("./pages/Academics"));
const Courses = lazyPage(() => import("./pages/Courses"));
const CourseChapters = lazyPage(() => import("./pages/CourseChapters"));
const NotesEditor = lazyPage(() => import("./pages/NotesEditor"));
const Questions = lazyPage(() => import("./pages/Questions"));
const Reports = lazyPage(() => import("./pages/Reports"));
const Requests = lazyPage(() => import("./pages/Requests"));
const Tokens = lazyPage(() => import("./pages/Tokens"));
const Users = lazyPage(() => import("./pages/Users"));
const Activity = lazyPage(() => import("./pages/Activity"));
const Security = lazyPage(() => import("./pages/Security"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      // Fail and show an error while offline, instead of pausing forever.
      networkMode: "always",
      refetchOnReconnect: true,
    },
    mutations: { networkMode: "always" },
  },
});

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const initialized = useAuthStore((s) => s.initialized);
  const session = useAuthStore((s) => s.session);
  const isAdmin = useIsAdmin();

  if (!initialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-primary">
        <div className="text-text-secondary">Loading…</div>
      </div>
    );
  }

  if (session && isAdmin) {
    return <Navigate to="/overview" replace />;
  }

  return <>{children}</>;
}

export default function App() {
  const initialize = useAuthStore((s) => s.initialize);

  useEffect(() => {
    initialize();
  }, [initialize]);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <Login />
              </PublicOnlyRoute>
            }
          />

          {/* EVERY admin page must live inside this block */}
          <Route element={<AdminLayout />}>
            <Route path="/overview" element={<Overview />} />
            <Route path="/tokens" element={<Tokens />} />
            <Route path="/questions" element={<Questions />} />
            <Route path="/courses" element={<Courses />} />
            <Route path="/users" element={<Users />} />
            <Route path="/attempts" element={<Attempts />} />
            <Route path="/academics" element={<Academics />} />
            <Route path="/courses/:courseId" element={<CourseChapters />} />
            <Route path="/courses/:courseId/chapters/:topicId" element={<NotesEditor />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/requests" element={<Requests />} />
            <Route path="/activity" element={<Activity />} />
            <Route path="/security" element={<Security />} />
          </Route>

          <Route path="/" element={<Navigate to="/overview" replace />} />
          <Route path="*" element={<Navigate to="/overview" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}