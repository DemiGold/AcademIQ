import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { useSemesters } from "../../hooks/queries";
import { calculate, classOf, formatGpa, GPA_RULES, repeatedCodes } from "../../lib/gpa";
import { plural, semesterName, sessionName } from "../../lib/utils";
import Button from "../../components/ui/Button";
import ErrorState from "../../components/ui/ErrorState";
import { EmptyState, List, Loading, PageHeader, Row, Section } from "../../components/ui/Page";
import { allResults, results } from "./records";

export default function GpaPage() {
  const { data: records, isLoading, isFetching, refetch } = useSemesters();
  if (isLoading) return <Loading label="Loading your records" />;
  if (!records) return <ErrorState what="your records" onRetry={() => void refetch()} retrying={isFetching} />;

  if (records.length === 0) {
    return (
      <div className="space-y-5">
        <PageHeader title="GPA" />
        <EmptyState title="Add your first semester" text="Enter your courses and grades to see your GPA. Only you can see them.">
          <Link to="/gpa/new">
            <Button>
              <Plus size={18} /> Add a semester
            </Button>
          </Link>
        </EmptyState>
        <Notice />
      </div>
    );
  }

  const total = calculate(allResults(records));
  const degreeClass = classOf(total.gpa);
  const repeated = repeatedCodes(allResults(records));
  const history = records.map((record, i) => ({
    record,
    own: calculate(results(record)),
    cgpa: calculate(allResults(records.slice(0, i + 1))).gpa,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="GPA"
        action={
          <Link to="/gpa/new">
            <Button size="sm">
              <Plus size={16} /> Add
            </Button>
          </Link>
        }
      />

      <section className="rounded-xl border border-bg-border bg-bg-secondary p-4 sm:p-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="text-sm text-text-secondary">CGPA</div>
            <div className="text-4xl font-bold text-text-primary tabular-nums mt-1">{formatGpa(total.gpa)}</div>
          </div>
          <div className="text-right text-sm text-text-secondary">
            {degreeClass && <div className="font-semibold text-text-primary">{degreeClass}, estimated</div>}
            <div>
              {total.points} points, {plural(total.units, "unit")}
            </div>
          </div>
        </div>
        <Trend values={history.map((h) => h.cgpa)} />
        {total.ungraded > 0 && (
          <p className="text-sm text-text-secondary mt-3">{plural(total.ungraded, "course")} without a grade left out.</p>
        )}
        {repeated.length > 0 && (
          <p className="text-sm text-text-secondary mt-3">
            {repeated.join(", ")} {repeated.length === 1 ? "appears" : "appear"} more than once. Every attempt is counted here.
            Check with your department how repeats are treated.
          </p>
        )}
      </section>

      <Section title="Semesters">
        <List>
          {[...history].reverse().map(({ record: r, own, cgpa }) => (
            <Row
              key={r.id}
              to={`/gpa/${r.id}`}
              title={`${r.level} Level, ${semesterName(r.semester)}`}
              detail={`${sessionName(r.session_start)} · ${plural(r.courses.length, "course")} · CGPA then ${formatGpa(cgpa)}${
                own.ungraded ? " · provisional" : ""
              }`}
              end={<span className="text-base font-semibold text-text-primary tabular-nums shrink-0">{formatGpa(own.gpa)}</span>}
            />
          ))}
        </List>
      </Section>
      <Notice />
    </div>
  );
}

/** CGPA after each semester, on the full 0 to 5 scale so small changes look small. */
function Trend({ values }: { values: (number | null)[] }) {
  const points = values.flatMap((v, i) => (v === null ? [] : [{ x: i, v }]));
  if (points.length < 2) return null;
  const max = Math.max(...Object.values(GPA_RULES.points));
  const x = (i: number) => 4 + (i / (values.length - 1)) * 292;
  const y = (v: number) => 56 - (v / max) * 50;
  return (
    <svg viewBox="0 0 300 60" className="w-full h-16 mt-4 text-brand-primary" role="img" aria-label={`CGPA by semester: ${values.map(formatGpa).join(", ")}`}>
      <line x1="0" y1="56" x2="300" y2="56" className="stroke-bg-border" />
      <polyline points={points.map((p) => `${x(p.x)},${y(p.v)}`).join(" ")} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      {points.map((p) => (
        <circle key={p.x} cx={x(p.x)} cy={y(p.v)} r="3" fill="currentColor" />
      ))}
    </svg>
  );
}

function Notice() {
  return (
    <p className="text-xs text-text-muted">
      Entered by you and visible only to you. Not an official UNILAG transcript.{" "}
      <Link to="/calculator" className="underline hover:text-text-secondary">
        Quick calculator
      </Link>
    </p>
  );
}
