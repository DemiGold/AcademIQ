import { Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuthStore } from "./stores/authStore";
import { startQuizSync } from "./services/quizSync";
import ErrorBoundary from "./components/ui/ErrorBoundary";
import PublicLayout from "./components/layout/PublicLayout";
import StudentLayout from "./components/layout/StudentLayout";
import NotFoundPage from "./features/not-found/NotFoundPage";
import { Loading } from "./components/ui/Page";
import { lazyPage } from "./lib/lazyPage";

const LandingPage = lazyPage(() => import("./features/landing/LandingPage"));
const LoginPage = lazyPage(() => import("./features/auth/pages/LoginPage"));
const RegisterPage = lazyPage(() => import("./features/auth/pages/RegisterPage"));
const ForgotPasswordPage = lazyPage(() => import("./features/auth/pages/ForgotPasswordPage"));
const ResetPasswordPage = lazyPage(() => import("./features/auth/pages/ResetPasswordPage"));
const CalculatorPage = lazyPage(() => import("./features/gpa/CalculatorPage"));
const HomePage = lazyPage(() => import("./features/home/HomePage"));
const CoursesListPage = lazyPage(() => import("./features/courses/CoursesListPage"));
const CourseDetailPage = lazyPage(() => import("./features/courses/CourseDetailPage"));
const StudyPage = lazyPage(() => import("./features/courses/StudyPage"));
const RevisePage = lazyPage(() => import("./features/revise/RevisePage"));
const AttemptPage = lazyPage(() => import("./features/quiz/AttemptPage"));
const WaitingPage = lazyPage(() => import("./features/quiz/WaitingPage"));
const QuizPage = lazyPage(() => import("./features/quiz/QuizPage"));
const GpaPage = lazyPage(() => import("./features/gpa/GpaPage"));
const SemesterPage = lazyPage(() => import("./features/gpa/SemesterPage"));
const ProfilePage = lazyPage(() => import("./features/profile/ProfilePage"));
const SubmissionsPage = lazyPage(() => import("./features/submissions/SubmissionsPage"));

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
          <Suspense fallback={<Loading />}>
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
                  <div className="px-4 sm:px-6 py-6 sm:py-10">
                    <CalculatorPage />
                  </div>
                }
              />

              {/* Catch-all 404 inside the public chrome */}
              <Route path="*" element={<NotFoundPage />} />
            </Route>

            {/* Student routes - auth required, tab bar */}
            <Route element={<StudentLayout />}>
              <Route path="/dashboard" element={<HomePage />} />
              <Route path="/courses" element={<CoursesListPage />} />
              <Route path="/courses/:code" element={<CourseDetailPage />} />
              <Route path="/courses/:code/study" element={<StudyPage />} />
              <Route path="/revise" element={<RevisePage />} />
              <Route path="/attempts/:id" element={<AttemptPage />} />
              <Route path="/quiz/waiting/:quizId" element={<WaitingPage />} />
              <Route path="/gpa" element={<GpaPage />} />
              <Route path="/gpa/new" element={<SemesterPage key="new" />} />
              <Route path="/gpa/:id" element={<SemesterPage />} />
              <Route path="/cgpa" element={<Navigate to="/gpa" replace />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/profile/submissions" element={<SubmissionsPage />} />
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
          </Routes>
          </Suspense>
        </BrowserRouter>
      </ErrorBoundary>
    </QueryClientProvider>
  );
}