import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAttemptHistory, usePracticeSummary, useRevisionQuestions } from "../../hooks/queries";
import { useStartQuiz } from "../../hooks/useStartQuiz";
import type { AttemptFilters } from "../../services/api";
import type { PracticeSummary, RevisionSource } from "../../lib/types";
import { chapterName, plural } from "../../lib/utils";
import Button from "../../components/ui/Button";
import ErrorState from "../../components/ui/ErrorState";
import { EmptyState, inputClass, List, Loading, PageHeader, Row, Section, Segmented } from "../../components/ui/Page";
import ReviewCard from "../quiz/components/ReviewCard";
import AttemptRow from "./AttemptRow";

type Tab = "history" | RevisionSource;

export default function RevisePage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as Tab | null) ?? "history";
  const { data, isLoading, isFetching, refetch } = usePracticeSummary();

  return (
    <div className="space-y-5">
      <PageHeader back={{ to: "/dashboard", label: "Home" }} title="Revise" subtitle="Practice scores. Separate from your GPA." />
      <Segmented
        label="Section"
        value={tab}
        onChange={(t) => setParams(t === "history" ? {} : { tab: t }, { replace: true })}
        options={[
          { value: "history", label: "History" },
          { value: "mistakes", label: "Mistakes" },
          { value: "saved", label: "Saved" },
        ]}
      />
      {isLoading ? (
        <Loading />
      ) : !data ? (
        <ErrorState what="your practice" onRetry={() => void refetch()} retrying={isFetching} />
      ) : tab === "history" ? (
        <History summary={data} />
      ) : (
        <Pool key={tab} source={tab} summary={data} />
      )}
    </div>
  );
}

const PERIODS = { all: "Any time", "7": "Last 7 days", "30": "Last 30 days" };
const BANDS: Record<string, { label: string; min?: number; max?: number }> = {
  all: { label: "Any score" },
  low: { label: "Under 50%", max: 49 },
  mid: { label: "50 to 69%", min: 50, max: 69 },
  high: { label: "70% and above", min: 70 },
};

function History({ summary }: { summary: PracticeSummary }) {
  const [courseId, setCourseId] = useState("");
  const [period, setPeriod] = useState<{ days: string; since?: string }>({ days: "all" });
  const [band, setBand] = useState("all");
  const filters: AttemptFilters = {
    courseId: courseId || undefined,
    since: period.since,
    min: BANDS[band].min,
    max: BANDS[band].max,
  };
  const { data, isLoading, isFetching, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useAttemptHistory(filters);
  const rows = data?.pages.flatMap((p) => p.rows) ?? [];
  const practised = summary.courses.filter((c) => c.attempts > 0);
  const filtered = !!courseId || period.days !== "all" || band !== "all";

  return (
    <div className="space-y-6">
      {practised.length > 0 && (
        <Section title="By course">
          <List>
            {practised.map((c) => (
              <Row
                key={c.course_id}
                title={c.course_code}
                detail={`${plural(c.attempts, "quiz", "quizzes")}${c.best !== null ? `, best ${c.best}%` : ""}`}
                end={
                  c.average !== null && (
                    <span className="text-right shrink-0">
                      <span className="block text-base font-semibold text-text-primary tabular-nums">{c.average}%</span>
                      <span className="block text-xs text-text-muted">average</span>
                    </span>
                  )
                }
              />
            ))}
          </List>
        </Section>
      )}

      {summary.weak_topics.length > 0 && (
        <Section title="Worth another look">
          <List>
            {summary.weak_topics.map((t) => (
              <Row
                key={t.topic_id}
                to={`/courses/${t.course_code}?tab=practice&topic=${t.topic_id}`}
                title={chapterName(t.topic_name)}
                detail={`${t.course_code}, ${t.percent}% of ${t.answers} answers correct`}
              />
            ))}
          </List>
        </Section>
      )}

      <Section title="Attempts">
        {(rows.length > 0 || filtered) && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3">
            <select aria-label="Course" className={inputClass} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              <option value="">All courses</option>
              {summary.courses.map((c) => (
                <option key={c.course_id} value={c.course_id}>
                  {c.course_code}
                </option>
              ))}
            </select>
            <select
              aria-label="Period"
              className={inputClass}
              value={period.days}
              onChange={(e) => {
                const days = e.target.value;
                setPeriod({
                  days,
                  since: days === "all" ? undefined : new Date(Date.now() - Number(days) * 86_400_000).toISOString(),
                });
              }}
            >
              {Object.entries(PERIODS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <select aria-label="Score" className={inputClass} value={band} onChange={(e) => setBand(e.target.value)}>
              {Object.entries(BANDS).map(([value, { label }]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        )}
        {isLoading ? (
          <Loading />
        ) : !data ? (
          <ErrorState what="your attempts" onRetry={() => void refetch()} retrying={isFetching} />
        ) : rows.length === 0 ? (
          <EmptyState
            title={filtered ? "No attempts match" : "No quizzes yet"}
            text={filtered ? "Try a wider filter." : "Every quiz you finish is kept here, with the answers."}
          >
            {!filtered && (
              <Link to="/courses">
                <Button>Choose a course</Button>
              </Link>
            )}
          </EmptyState>
        ) : (
          <div className="space-y-3">
            <List>
              {rows.map((a) => (
                <AttemptRow key={a.id} attempt={a} />
              ))}
            </List>
            {hasNextPage && (
              <Button variant="secondary" fullWidth loading={isFetchingNextPage} onClick={() => void fetchNextPage()}>
                Show more
              </Button>
            )}
          </div>
        )}
      </Section>
    </div>
  );
}

const EMPTY = {
  mistakes: ["Nothing to revise", "Questions you miss in a quiz collect here until you get them right."],
  saved: ["Nothing saved", "Use Save on any question after a quiz to keep it here."],
} as const;

/** Mistakes or saved questions, one course at a time. */
function Pool({ source, summary }: { source: RevisionSource; summary: PracticeSummary }) {
  const courses = summary.courses.filter((c) => c[source] > 0);
  const [picked, setPicked] = useState<string | null>(null);
  const course = courses.find((c) => c.course_id === picked) ?? courses[0];
  const { data, isLoading, isFetching, refetch } = useRevisionQuestions(source, course?.course_id);
  const { startQuiz, starting, quizDialog, quizError } = useStartQuiz();
  const [shown, setShown] = useState(20);

  if (!course) return <EmptyState title={EMPTY[source][0]} text={EMPTY[source][1]} />;

  return (
    <div className="space-y-4">
      <select
        aria-label="Course"
        className={inputClass}
        value={course.course_id}
        onChange={(e) => {
          setPicked(e.target.value);
          setShown(20);
        }}
      >
        {courses.map((c) => (
          <option key={c.course_id} value={c.course_id}>
            {c.course_code} ({c[source]})
          </option>
        ))}
      </select>
      <Button
        fullWidth
        loading={starting}
        onClick={() =>
          startQuiz({
            courseId: course.course_id,
            courseCode: course.course_code,
            courseName: course.course_name,
            mode: "revision",
            source,
            count: 20,
          })
        }
      >
        Practise {course[source] > 20 ? "20 of these" : "these"}
      </Button>
      {quizError}
      {isLoading ? (
        <Loading />
      ) : !data ? (
        <ErrorState what="these questions" onRetry={() => void refetch()} retrying={isFetching} />
      ) : (
        <>
          {data.slice(0, shown).map((q, i) => (
            <ReviewCard key={q.id} question={q} number={i + 1} showStatus={false} />
          ))}
          {data.length > shown && (
            <Button variant="secondary" fullWidth onClick={() => setShown((n) => n + 20)}>
              Show more
            </Button>
          )}
        </>
      )}
      {quizDialog}
    </div>
  );
}
