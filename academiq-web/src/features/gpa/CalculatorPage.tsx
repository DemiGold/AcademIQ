import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { useAuthStore } from "../../stores/authStore";
import { calculate, classOf, formatGpa } from "../../lib/gpa";
import { plural } from "../../lib/utils";
import Button from "../../components/ui/Button";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import { List, PageHeader } from "../../components/ui/Page";
import CourseFields from "./CourseFields";
import { emptyCourse, toResult } from "./draftCourse";
import { loadCalculator, saveCalculator } from "./calculatorStorage";

/** The public calculator. Works without an account and sends nothing anywhere. */
export default function CalculatorPage() {
  const loggedIn = useAuthStore((s) => !!s.session);
  const [courses, setCourses] = useState(() => {
    const saved = loadCalculator();
    return saved.length ? saved : [emptyCourse(), emptyCourse(), emptyCourse()];
  });
  const [clearing, setClearing] = useState(false);
  useEffect(() => saveCalculator(courses.filter((c) => c.code || c.units || c.grade)), [courses]);

  const total = calculate(courses.map(toResult));
  const degreeClass = classOf(total.gpa);

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <PageHeader title="GPA calculator" subtitle="Enter units and grades on UNILAG's 5-point scale." />
      <section aria-live="polite" className="rounded-xl border border-bg-border bg-bg-secondary p-4 flex items-end justify-between gap-4">
        <div>
          <div className="text-sm text-text-secondary">GPA</div>
          <div className="text-4xl font-bold text-text-primary tabular-nums mt-1">{formatGpa(total.gpa)}</div>
        </div>
        <div className="text-right text-sm text-text-secondary">
          {degreeClass && <div className="font-semibold text-text-primary">{degreeClass}, estimated</div>}
          <div>
            {total.points} points, {plural(total.units, "unit")}
          </div>
        </div>
      </section>
      <List>
        {courses.map((c, i) => (
          <CourseFields
            key={c.key}
            course={c}
            number={i + 1}
            onChange={(change) => setCourses((list) => list.map((x) => (x.key === c.key ? { ...x, ...change } : x)))}
            onRemove={() => setCourses((list) => list.filter((x) => x.key !== c.key))}
          />
        ))}
      </List>
      <div className="flex gap-2">
        <Button variant="secondary" fullWidth onClick={() => setCourses((list) => [...list, emptyCourse()])}>
          <Plus size={16} /> Add a course
        </Button>
        {courses.length > 0 && (
          <Button variant="ghost" onClick={() => setClearing(true)}>
            Clear
          </Button>
        )}
      </div>
      <p className="text-sm text-text-secondary">
        Kept on this device only.{" "}
        <Link to={loggedIn ? "/gpa/new" : "/register"} className="font-semibold text-brand-primary hover:underline">
          {loggedIn ? "Save it to a semester" : "Create a free account to track your CGPA"}
        </Link>
      </p>
      <ConfirmDialog
        open={clearing}
        title="Clear every course?"
        message="This empties the calculator on this device. Saved semesters are not affected."
        confirmLabel="Clear"
        tone="danger"
        onConfirm={() => {
          setClearing(false);
          setCourses([emptyCourse()]);
        }}
        onCancel={() => setClearing(false)}
      />
    </div>
  );
}
