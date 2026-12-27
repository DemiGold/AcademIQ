import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuthStore } from "./stores/authStore";
import { startQuizSync } from "./services/quizSync";
import ErrorBoundary from "./components/ui/ErrorBoundary";
import PublicLayout from "./components/layout/PublicLayout";
import StudentLayout from "./components/layout/StudentLayout";
import {
  LoginPage,
  RegisterPage,
  ForgotPasswordPage,
  ResetPasswordPage,
} from "./features/auth";
import DashboardPage from "./features/dashboard/DashboardPage";
import CourseDetailPage from "./features/courses/CourseDetailPage";
import CoursesListPage from "./features/courses/CoursesListPage";
import QuizPage from "./features/quiz/QuizPage";
import ResultPage from "./features/quiz/ResultPage";
import CGPACalculatorPage from "./features/cgpa/CGPACalculatorPage";
import ProfilePage from "./features/profile/ProfilePage";
import LandingPage from "./features/landing/LandingPage";
import NotFoundPage from "./features/not-found/NotFoundPage";
import StudyPage from "./features/courses/StudyPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      // By default requests are paused while offline and never fail, which made
      // pages look empty. This lets them fail, show an error, and retry later.
      networkMode: "always",
      refetchOnReconnect: true,
    },
  },
});

/**
 * Auth-only guard. Renders children full-screen (no tab bar).
 * Used for quiz pages which need the entire viewport.
 */
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const initialized = useAuthStore((s) => s.initialized);
  const session = useAuthStore((s) => s.session);

  if (!initialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-primary">
        <div className="text-text-secondary">Loading...</div>
      </div>
    );
  }

  if (!session) return <Navigate to="/login" replace />;

  return <>{children}</>;
}

/**
 * Guests-only guard. Redirects logged-in users away from auth pages
 * so they never see the login form again once they're already in.
 */
function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const initialized = useAuthStore((s) => s.initialized);
  const session = useAuthStore((s) => s.session);

  if (!initialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-primary">
        <div className="text-text-secondary">Loading...</div>
      </div>
    );
  }

  if (session) return <Navigate to="/dashboard" replace />;

  return <>{children}</>;
}

export default function App() {
  const initialize = useAuthStore((s) => s.initialize);

  useEffect(() => {
    initialize();
  }, [initialize]);

  useEffect(() => startQuizSync(), []);

  return (
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>
        <BrowserRouter>
          <Routes>
            {/* Public routes */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<LandingPage />} />

              <Route
                path="/login"
                element={
                  <PublicOnlyRoute>
                    <LoginPage />
                  </PublicOnlyRoute>
                }
              />

              <Route
                path="/register"
                element={
                  <PublicOnlyRoute>
                    <RegisterPage />
                  </PublicOnlyRoute>
                }
              />

              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route
                path="/calculator"
                element={
                  <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
                    <CGPACalculatorPage />
                  </div>
                }
              />

              {/* Catch-all 404 inside the public chrome */}
              <Route path="*" element={<NotFoundPage />} />
            </Route>

            {/* Student routes - auth required, tab bar */}
            <Route element={<StudentLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/courses" element={<CoursesListPage />} />
              <Route path="/courses/:code" element={<CourseDetailPage />} />
              <Route path="/courses/:code/study" element={<StudyPage />} />
              <Route path="/cgpa" element={<CGPACalculatorPage />} />
              <Route path="/profile" element={<ProfilePage />} />
            </Route>

            {/* Quiz routes - auth required, FULL-SCREEN (no tab bar) */}
            <Route
              path="/quiz/:code"
              element={
                <ProtectedRoute>
                  <QuizPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/quiz/:code/result"
              element={
                <ProtectedRoute>
                  <ResultPage />
                </ProtectedRoute>
              }
            />
          </Routes>
        </BrowserRouter>
      </ErrorBoundary>
    </QueryClientProvider>
  );
}