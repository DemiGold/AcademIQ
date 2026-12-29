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
import { chapterName, isPremium, plural, semesterName, sessionName } from "../../lib/utils";
import { coursesFor } from "../courses/placement";
import { allResults } from "../gpa/records";
import CourseRow from "../courses/CourseRow";
import AttemptRow from "../revise/AttemptRow";
import ErrorState from "../../components/ui/ErrorState";
import { EmptyState, List, Loading, PageHeader, Row, Section } from "../../components/ui/Page";
import PremiumBanner from "../dashboard/components/PremiumBanner";

export default function HomePage() {
  const profile = useAuthStore((s) => s.profile);
  const { level, levelOpen, semester, session } = useAcademicPosition();
  const courses = useCourses();
  const attempts = useRecentAttempts(3);
  const practice = usePracticeSummary();
  const semesters = useSemesters();
  const submissions = useSubmissions();

  const list = courses.data && coursesFor(courses.data, levelOpen ? level : null, semester);
  const lastOpened = courses.data
    ?.filter((c) => c.last_opened_at && c.topics_read < c.topics)
    .sort((a, b) => b.last_opened_at!.localeCompare(a.last_opened_at!))[0];
  const mistakes = practice.data?.courses.reduce((n, c) => n + c.mistakes, 0) ?? 0;
  const updates = submissions.data
    ? [...submissions.data.reports, ...submissions.data.requests].filter((x) => x.unread).length
    : 0;
  const cgpa = semesters.data?.length ? calculate(allResults(semesters.data)) : null;

  return (
    <div className="space-y-7">
      <PageHeader
        title={`Hi ${profile?.full_name?.split(" ")[0] ?? "there"}`}
        subtitle={[level && `${level} Level`, semesterName(semester), session && sessionName(session)].filter(Boolean).join(", ")}
      />

      {updates > 0 && (
        <List>
          <Row to="/profile/submissions" title={plural(updates, "update")} detail="On your reports and course requests" />
        </List>
      )}
      {profile && !isPremium(profile) && <PremiumBanner compact />}

      <Section title="Your courses" link={{ to: "/courses", label: "All courses" }}>
        {courses.isLoading ? (
          <Loading />
        ) : !list ? (
          <ErrorState what="your courses" onRetry={() => void courses.refetch()} retrying={courses.isFetching} />
        ) : list.length === 0 ? (
          <EmptyState title="No courses here yet" text="Nothing has been published for this semester at your level." />
        ) : (
          <List>
            {lastOpened && (
              <Row
                to={`/courses/${lastOpened.code}/study`}
                title={`Continue ${lastOpened.code}`}
                detail={`${lastOpened.topics_read} of ${lastOpened.topics} chapters read`}
              />
            )}
            {list
              .filter((c) => c.id !== lastOpened?.id)
              .slice(0, 5)
              .map((c) => (
                <CourseRow key={c.id} course={c} />
              ))}
          </List>
        )}
      </Section>

      <Section title="Revision" link={attempts.data?.total ? { to: "/revise", label: "All attempts" } : undefined}>
        {attempts.isLoading ? (
          <Loading />
        ) : !attempts.data ? (
          <ErrorState what="your attempts" onRetry={() => void attempts.refetch()} retrying={attempts.isFetching} />
        ) : attempts.data.rows.length === 0 ? (
          <EmptyState title="No quizzes yet" text="Open a course and try ten questions. Your results will show up here." />
        ) : (
          <List>
            {mistakes > 0 && (
              <Row to="/revise?tab=mistakes" title={`${plural(mistakes, "question")} to revise`} detail="From quizzes you've taken" />
            )}
            {attempts.data.rows.map((a) => (
              <AttemptRow key={a.id} attempt={a} />
            ))}
          </List>
        )}
      </Section>

      <Section title="GPA">
        <List>
          {semesters.isLoading ? (
            <Row title="Loading your records" />
          ) : semesters.isError && !semesters.data ? (
            <Row to="/gpa" title="We couldn't load your records" detail="Open GPA to try again" />
          ) : cgpa ? (
            <Row
              to="/gpa"
              title={`CGPA ${formatGpa(cgpa.gpa)}`}
              detail={`${plural(cgpa.units, "unit")} over ${plural(semesters.data!.length, "semester")}`}
            />
          ) : (
            <Row to="/gpa/new" title="Add your first semester" detail="Work out your GPA and keep it here, privately" />
          )}
        </List>
      </Section>
      {practice.data?.weak_topics[0] && (
        <p className="text-sm text-text-secondary">
          Weakest chapter so far: {practice.data.weak_topics[0].course_code},{" "}
          {chapterName(practice.data.weak_topics[0].topic_name)} ({practice.data.weak_topics[0].percent}%).
        </p>
      )}
    </div>
  );
}
