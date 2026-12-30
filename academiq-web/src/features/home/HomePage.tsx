import { Link } from "react-router-dom";
import { ArrowRight, Bookmark, RefreshCcw, Target } from "lucide-react";
import { useAuthStore } from "../../stores/authStore";
import {
  useAcademicPosition,
  useCourses,
  usePracticeSummary,
  useRecentAttempts,
  useSemesters,
  useSubmissions,
} from "../../hooks/queries";
import { calculate, formatGpa } from "../../lib/gpa";
import type { Course } from "../../lib/types";
import { chapterName, isPremium, plural } from "../../lib/utils";
import { coursesFor } from "../courses/placement";
import { allResults } from "../gpa/records";
import AttemptRow from "../revise/AttemptRow";
import ErrorState from "../../components/ui/ErrorState";
import { EmptyState, List, Loading, PageHeader, ProgressBar, Row, Section } from "../../components/ui/Page";
import PremiumBanner from "../dashboard/components/PremiumBanner";
import { nextStep, quizAverage, type NextStep } from "./nextStep";
import { useGreeting } from "./useGreeting";

const SHOWN = 4;

export default function HomePage() {
  const premium = isPremium(useAuthStore((s) => s.profile));
  const greeting = useGreeting();
  const { level, levelOpen, semester } = useAcademicPosition();
  const courses = useCourses();
  const attempts = useRecentAttempts(3);
  const practice = usePracticeSummary();
  const semesters = useSemesters();
  const submissions = useSubmissions();

  const list = courses.data && coursesFor(courses.data, levelOpen ? level : null, semester);
  const updates = submissions.data
    ? [...submissions.data.reports, ...submissions.data.requests].filter((x) => x.unread).length
    : 0;
  const deciding = courses.isLoading || practice.isLoading;
  const step = !deciding && courses.data && list ? nextStep(courses.data, list, practice.data, premium) : null;

  const cgpa = semesters.data?.length ? calculate(allResults(semesters.data)) : null;
  const average = practice.data ? quizAverage(practice.data) : null;
  const count = (key: "attempts" | "mistakes" | "saved") => practice.data?.courses.reduce((n, c) => n + c[key], 0) ?? 0;
  const weak = practice.data?.weak_topics[0];

  return (
    <>
      {/* On phones the top bar shows this greeting instead. */}
      <div className="sr-only md:not-sr-only md:mb-6">
        <PageHeader title={greeting.title} subtitle={greeting.subtitle} />
      </div>

      <div className="space-y-6">
        <div className="space-y-3">
          {deciding ? (
            <div className="h-[188px] rounded-2xl bg-bg-tertiary animate-pulse" role="status">
              <span className="sr-only">Loading</span>
            </div>
          ) : (
            step && <NextStepCard step={step} />
          )}
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <Stat
              to={semesters.data?.length === 0 ? "/gpa/new" : "/gpa"}
              value={semesters.data?.length === 0 ? "Add" : cgpa ? formatGpa(cgpa.gpa) : "-"}
              label="CGPA"
            />
            <Stat to="/revise" value={average === null ? "-" : `${average}%`} label="Quiz average" />
            {premium ? (
              <Stat to="/courses" value={courses.data ? String(courses.data.reduce((n, c) => n + c.topics_read, 0)) : "-"} label="Chapters read" />
            ) : (
              <Stat to="/revise" value={practice.data ? String(count("attempts")) : "-"} label="Quizzes taken" />
            )}
          </div>
        </div>

        {updates > 0 && (
          <List>
            <Row to="/profile/submissions" title={plural(updates, "update")} detail="On your reports and course requests" />
          </List>
        )}

        <Section title="Your courses" link={{ to: "/courses", label: "See all" }}>
          {courses.isLoading ? (
            <Loading />
          ) : !list ? (
            <ErrorState what="your courses" onRetry={() => void courses.refetch()} retrying={courses.isFetching} />
          ) : list.length === 0 ? (
            <EmptyState title="No courses here yet" text="Nothing has been published for this semester at your level." />
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
              {list.slice(0, SHOWN).map((c) => (
                <CourseCard key={c.id} course={c} />
              ))}
            </div>
          )}
        </Section>

        {/* Always shown: the menu has no Revise tab, so this is the way in. */}
        <Section title="Revise" link={{ to: "/revise", label: "All results" }}>
          {practice.isError && !practice.data ? (
            <ErrorState what="your practice" onRetry={() => void practice.refetch()} retrying={practice.isFetching} />
          ) : (
            <List>
              <Row
                to="/revise?tab=mistakes"
                lead={<RefreshCcw size={18} className="text-brand-primary shrink-0" />}
                title="Mistakes"
                end={<Count n={count("mistakes")} />}
              />
              <Row
                to="/revise?tab=saved"
                lead={<Bookmark size={18} className="text-brand-primary shrink-0" />}
                title="Saved questions"
                end={<Count n={count("saved")} />}
              />
              {weak && (
                <Row
                  to={`/courses/${weak.course_code}?tab=practice&topic=${weak.topic_id}`}
                  lead={<Target size={18} className="text-brand-primary shrink-0" />}
                  title={chapterName(weak.topic_name)}
                  detail={`Weakest chapter, ${weak.course_code}`}
                  end={<span className="text-sm font-semibold text-text-secondary tabular-nums shrink-0">{weak.percent}%</span>}
                />
              )}
            </List>
          )}
        </Section>

        {attempts.isError && !attempts.data ? (
          <Section title="Recent results">
            <ErrorState what="your attempts" onRetry={() => void attempts.refetch()} retrying={attempts.isFetching} />
          </Section>
        ) : (
          !!attempts.data?.rows.length && (
            <Section title="Recent results">
              <List>
                {attempts.data.rows.map((a) => (
                  <AttemptRow key={a.id} attempt={a} />
                ))}
              </List>
            </Section>
          )
        )}

        {!premium && <PremiumBanner compact />}
      </div>
    </>
  );
}

// Fixed blues: the dark theme's lighter brand blue is too pale behind white text.
function NextStepCard({ step }: { step: NextStep }) {
  return (
    <Link
      to={step.to}
      className="block rounded-2xl bg-gradient-to-br from-[#1A5276] to-[#21618C] p-5 text-white shadow-sm active:opacity-95 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-secondary focus-visible:ring-offset-2 focus-visible:ring-offset-bg-primary"
    >
      <span className="block text-sm font-medium text-white/85">{step.label}</span>
      <span className="block text-2xl font-bold tracking-tight mt-0.5 line-clamp-2">{step.title}</span>
      <span className="block text-sm text-white/85 mt-1">{step.detail}</span>
      {step.progress && (
        <span className="block h-1.5 rounded-full bg-white/25 overflow-hidden mt-3" aria-hidden="true">
          <span
            className="block h-full rounded-full bg-white"
            style={{ width: `${(step.progress.value / step.progress.total) * 100}%` }}
          />
        </span>
      )}
      <span className="mt-4 flex sm:inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-white text-[#1A5276] text-base font-semibold">
        {step.action} <ArrowRight size={18} aria-hidden="true" />
      </span>
    </Link>
  );
}

function Stat({ to, value, label }: { to: string; value: string; label: string }) {
  return (
    <Link
      to={to}
      className="flex flex-col items-center justify-center min-w-0 min-h-[72px] px-1 py-2 rounded-xl border border-bg-border bg-bg-secondary text-center active:bg-bg-tertiary hover:bg-bg-tertiary/60 transition"
    >
      <span className="text-xl font-bold text-text-primary tabular-nums">{value}</span>
      <span className="text-xs text-text-secondary">{label}</span>
    </Link>
  );
}

const Count = ({ n }: { n: number }) => (
  <span className="text-sm font-semibold text-text-secondary tabular-nums shrink-0">{n}</span>
);

function CourseCard({ course: c }: { course: Course }) {
  return (
    <Link
      to={`/courses/${c.code}`}
      className="flex flex-col min-w-0 min-h-[116px] p-3.5 rounded-xl border border-bg-border bg-bg-secondary active:bg-bg-tertiary hover:border-brand-primary/40 transition"
    >
      <span className="text-base font-bold text-text-primary">{c.code}</span>
      <span className="text-sm text-text-secondary line-clamp-2 mb-3">{c.name}</span>
      <span className="mt-auto block">
        {c.topics_read > 0 ? (
          <>
            <ProgressBar value={c.topics_read} total={c.topics} label={`${c.code} chapters read`} />
            <span className="block text-xs text-text-muted mt-1.5 tabular-nums">
              {c.topics_read} of {c.topics} read
            </span>
          </>
        ) : (
          <span className="block text-xs text-text-muted">{plural(c.available_questions, "question")}</span>
        )}
      </span>
    </Link>
  );
}
