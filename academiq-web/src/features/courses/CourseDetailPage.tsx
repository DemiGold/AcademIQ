import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Check, Lock } from "lucide-react";
import { useCourse, useTopics } from "../../hooks/queries";
import { useStartQuiz } from "../../hooks/useStartQuiz";
import { useAuthStore } from "../../stores/authStore";
import { MAX_QUIZ_QUESTIONS, quizSize } from "../../lib/quiz";
import { chapterName, classNames, isPremium, plural } from "../../lib/utils";
import type { Course, Topic } from "../../lib/types";
import Button from "../../components/ui/Button";
import ErrorState from "../../components/ui/ErrorState";
import { EmptyState, Field, inputClass, List, Loading, PageHeader, Segmented } from "../../components/ui/Page";

type Tab = "chapters" | "practice";

export default function CourseDetailPage() {
  const { code } = useParams<{ code: string }>();
  const [params, setParams] = useSearchParams();
  const premium = isPremium(useAuthStore((s) => s.profile));
  const { course, data, isLoading, isFetching, refetch } = useCourse(code);
  const topics = useTopics(course?.id);
  // Free students can't open notes, so their page starts on practice.
  const tab = (params.get("tab") as Tab | null) ?? (premium ? "chapters" : "practice");

  if (isLoading) return <Loading label="Loading course" />;
  if (!data) return <ErrorState what="this course" onRetry={() => void refetch()} retrying={isFetching} />;
  if (!course) {
    return (
      <EmptyState title={`${code} isn't open to you`} text="It may not be published yet, or it's for another level or faculty.">
        <Link to="/courses">
          <Button variant="secondary">Back to courses</Button>
        </Link>
      </EmptyState>
    );
  }

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <PageHeader
        back={{ to: "/courses", label: "Courses" }}
        title={course.code}
        subtitle={[course.name, course.credit_units !== null && plural(course.credit_units, "unit")].filter(Boolean).join(", ")}
      />
      <Segmented
        label="Section"
        value={tab}
        onChange={(t) => setParams({ tab: t }, { replace: true })}
        options={[
          { value: "chapters", label: "Chapters" },
          { value: "practice", label: "Practice" },
        ]}
      />
      {topics.isLoading ? (
        <Loading label="Loading chapters" />
      ) : !topics.data ? (
        <ErrorState what="the chapters" onRetry={() => void topics.refetch()} retrying={topics.isFetching} />
      ) : tab === "chapters" ? (
        <Chapters course={course} topics={topics.data} premium={premium} />
      ) : (
        <Practice course={course} topics={topics.data} />
      )}
    </div>
  );
}

function Chapters({ course, topics, premium }: { course: Course; topics: Topic[]; premium: boolean }) {
  if (topics.length === 0) return <EmptyState title="No chapters yet" text="They're being prepared." />;
  return (
    <div className="space-y-3">
      {!premium && (
        <p className="text-sm text-text-secondary">
          Study notes are for premium students.{" "}
          <Link to="/profile" className="font-semibold text-brand-primary hover:underline">
            Unlock them
          </Link>
        </p>
      )}
      <List>
        {topics.map((t, i) => (
          <Link
            key={t.id}
            to={premium ? `/courses/${course.code}/study?topic=${t.id}` : `/courses/${course.code}?tab=practice&topic=${t.id}`}
            className="flex items-center gap-3 px-4 py-3 min-h-[60px] hover:bg-bg-tertiary/60 transition"
          >
            <span
              className={classNames(
                "shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold tabular-nums",
                t.read_at ? "bg-brand-success/15 text-brand-success" : "bg-bg-tertiary text-text-secondary"
              )}
            >
              {t.read_at ? <Check size={14} aria-label="Read" /> : i + 1}
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold text-text-primary">{chapterName(t.name)}</span>
              <span className="block text-sm text-text-secondary mt-0.5">
                {t.words > 0 ? `${Math.max(1, Math.round(t.words / 200))} min read` : "Notes coming soon"} ·{" "}
                {plural(t.available_questions, "question")}
              </span>
            </span>
            {!premium && t.words > 0 && <Lock size={16} className="text-text-muted shrink-0" aria-label="Premium" />}
          </Link>
        ))}
      </List>
    </div>
  );
}

const COUNTS = [10, 20, 50, 0];

function Practice({ course, topics }: { course: Course; topics: Topic[] }) {
  const [params] = useSearchParams();
  const { startQuiz, starting, quizDialog, quizError } = useStartQuiz();
  const [topicId, setTopicId] = useState(params.get("topic") ?? "");
  const [count, setCount] = useState(10);
  const [ownTime, setOwnTime] = useState(false);
  const [minutes, setMinutes] = useState(10);

  const topic = topics.find((t) => t.id === topicId);
  const available = topic ? topic.available_questions : course.available_questions;
  const locked = (topic ? topic.total_questions : course.total_questions) - available;
  const size = quizSize(count, available);
  const base = { courseId: course.id, courseCode: course.code, courseName: course.name };

  return (
    <div className="space-y-5">
      <form
        className="rounded-xl border border-bg-border bg-bg-secondary p-4 sm:p-5 space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          startQuiz({ ...base, topicId: topic?.id, topicName: topic?.name, count, mode: "practice", minutes: ownTime ? minutes : null });
        }}
      >
        <Field label="Chapter">
          <select className={inputClass} value={topic?.id ?? ""} onChange={(e) => setTopicId(e.target.value)}>
            <option value="">All chapters</option>
            {topics.map((t, i) => (
              <option key={t.id} value={t.id}>
                {i + 1}. {chapterName(t.name)}
              </option>
            ))}
          </select>
        </Field>
        <div>
          <div className="text-sm font-semibold text-text-primary mb-1.5">Questions</div>
          <Segmented
            label="Questions"
            value={count}
            onChange={setCount}
            options={COUNTS.map((n) => ({
              value: n,
              label: n > 0 ? String(n) : available > MAX_QUIZ_QUESTIONS ? `Max ${MAX_QUIZ_QUESTIONS}` : "All",
            }))}
          />
        </div>
        <div>
          <label className="flex items-center gap-2.5 min-h-[44px] text-sm text-text-primary">
            <input type="checkbox" checked={ownTime} onChange={(e) => setOwnTime(e.target.checked)} className="w-5 h-5 accent-brand-primary" />
            Set my own time
          </label>
          {ownTime && (
            <label className="flex items-center gap-2 mt-1 text-sm text-text-secondary">
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={180}
                value={minutes || ""}
                onChange={(e) => setMinutes(Math.min(180, Math.max(0, parseInt(e.target.value) || 0)))}
                className={`${inputClass} !w-24`}
              />
              minutes
            </label>
          )}
        </div>
        {/* On phones Start stays in reach, just above the menu. */}
        <div className="sticky z-10 bottom-[calc(72px_+_env(safe-area-inset-bottom,0px))] md:static bg-bg-secondary rounded-lg">
          <Button type="submit" size="lg" fullWidth loading={starting} disabled={starting || size === 0 || (ownTime && minutes < 1)}>
            {size === 0 ? "No questions yet" : `Start ${plural(size, "question")}, ${ownTime ? minutes : size} min`}
          </Button>
        </div>
        {quizError}
        {locked > 0 && (
          <p className="text-sm text-text-secondary">
            {plural(locked, "more question")} with premium.{" "}
            <Link to="/profile" className="font-semibold text-brand-primary hover:underline">
              Unlock
            </Link>
          </p>
        )}
      </form>

      {course.mock_questions !== null && course.mock_minutes !== null && (
        <div className="rounded-xl border border-bg-border bg-bg-secondary p-4 sm:p-5">
          <h2 className="text-base font-semibold text-text-primary">Mock exam</h2>
          <p className="text-sm text-text-secondary mt-1 mb-4">
            {plural(course.mock_questions, "question")} from every chapter in {course.mock_minutes} minutes.
          </p>
          {available < course.mock_questions && !topic ? (
            <p className="text-sm text-text-secondary">
              This needs the full question bank.{" "}
              <Link to="/profile" className="font-semibold text-brand-primary hover:underline">
                Go premium
              </Link>
            </p>
          ) : (
            <Button variant="secondary" fullWidth disabled={starting} onClick={() => startQuiz({ ...base, mode: "mock" })}>
              Start mock exam
            </Button>
          )}
        </div>
      )}
      {quizDialog}
    </div>
  );
}
