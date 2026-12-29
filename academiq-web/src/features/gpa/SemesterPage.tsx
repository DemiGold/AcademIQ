import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { mine, useAcademicPosition, useCourses, useSemesters } from "../../hooks/queries";
import { deleteSemester, saveSemester, type SemesterRecord } from "../../services/api";
import { calculate, formatGpa, repeatedCodes, type Grade } from "../../lib/gpa";
import { plural, semesterName, sessionName } from "../../lib/utils";
import type { Course, Semester } from "../../lib/types";
import { useAuthStore } from "../../stores/authStore";
import { coursesFor } from "../courses/placement";
import Button from "../../components/ui/Button";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import ErrorState from "../../components/ui/ErrorState";
import { EmptyState, inputClass, List, Loading, PageHeader } from "../../components/ui/Page";
import CourseFields from "./CourseFields";
import { emptyCourse, toResult, type DraftCourse } from "./draftCourse";
import { loadCalculator } from "./calculatorStorage";

interface Draft {
  session: number;
  level: number;
  semester: Semester;
  courses: DraftCourse[];
}

/** Adds a semester, or edits a saved one. The GPA is worked out with or without saving. */
export default function SemesterPage() {
  const { id } = useParams<{ id: string }>();
  const { data: records, isLoading, isFetching, refetch } = useSemesters();
  const { setup } = useAcademicPosition();
  const courses = useCourses();

  if (isLoading || courses.isLoading) return <Loading />;
  if (!records) return <ErrorState what="your records" onRetry={() => void refetch()} retrying={isFetching} />;
  const record = records.find((r) => r.id === id);
  if (id && !record) return <EmptyState title="This record no longer exists" text="It may have been deleted on another device." />;
  return (
    // Remounted when the saved version changes, so the form never shows stale rows.
    <Editor key={`${record?.id}:${record?.updated_at}:${!!setup}`} record={record} records={records} catalogue={courses.data ?? []} />
  );
}

const fromCatalogue = (c: Course): DraftCourse => ({
  ...emptyCourse(),
  course_id: c.id,
  code: c.code,
  title: c.name,
  units: c.credit_units === null ? "" : String(c.credit_units),
});

function Editor({ record, records, catalogue }: { record?: SemesterRecord; records: SemesterRecord[]; catalogue: Course[] }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const { setup, level: myLevel, levelOpen, semester: nowSemester, session: nowSession } = useAcademicPosition();
  const draftKey = `academiq-gpa-draft:${userId}:${record?.id ?? "new"}`;

  const [initial] = useState<Draft>(() => {
    if (record) {
      return {
        session: record.session_start,
        level: record.level,
        semester: record.semester,
        courses: record.courses.map((c) => ({
          ...emptyCourse(),
          course_id: c.course_id,
          code: c.course_code,
          title: c.course_title,
          units: String(c.units),
          grade: (c.grade ?? "") as Grade | "",
          counts: c.counts,
        })),
      };
    }
    const level = levelOpen ? myLevel! : setup?.levels[0] ?? 100;
    return {
      session: nowSession ?? new Date().getFullYear(),
      level,
      semester: nowSemester,
      courses: coursesFor(catalogue, level, nowSemester).filter((c) => c.offerings.length > 0).map(fromCatalogue),
    };
  });
  const [draft, setDraft] = useState<Draft>(() => loadDraft(draftKey, record?.updated_at) ?? initial);
  const [touched, setTouched] = useState(() => loadDraft(draftKey, record?.updated_at) !== null);
  const [confirm, setConfirm] = useState<"replace" | "delete" | "leave" | null>(null);

  // Typed grades survive a dropped connection or a closed app until they are saved.
  useEffect(() => {
    if (!touched) return;
    try {
      localStorage.setItem(draftKey, JSON.stringify({ base: record?.updated_at ?? null, draft }));
    } catch {
      // Storage full: the form still works, it just isn't remembered.
    }
  }, [draft, draftKey, record?.updated_at, touched]);

  const update = (change: Partial<Draft>) => {
    setTouched(true);
    setDraft((d) => ({ ...d, ...change }));
  };
  const place = (change: Partial<Draft>) => {
    const next = { ...draft, ...change };
    // Until grades are typed, follow the catalogue of the chosen semester.
    if (!record && draft.courses.every((c) => c.grade === "")) {
      next.courses = coursesFor(catalogue, next.level, next.semester).filter((c) => c.offerings.length > 0).map(fromCatalogue);
    }
    setTouched(true);
    setDraft(next);
  };
  const setCourse = (key: string, change: Partial<DraftCourse>) =>
    update({ courses: draft.courses.map((c) => (c.key === key ? { ...c, ...change } : c)) });

  const filled = draft.courses.filter((c) => c.code.trim());
  const total = calculate(filled.map(toResult));
  const missingUnits = filled.filter((c) => c.units === "");
  const repeated = repeatedCodes(filled);
  const clash = records.find(
    (r) => r.id !== record?.id && r.session_start === draft.session && r.level === draft.level && r.semester === draft.semester
  );
  const calculator = record ? [] : loadCalculator();
  const offered = coursesFor(catalogue, draft.level, draft.semester).filter(
    (c) => c.offerings.length > 0 && !draft.courses.some((d) => d.code.replace(/\s/g, "") === c.code)
  );

  const done = () => {
    localStorage.removeItem(draftKey);
    void queryClient.invalidateQueries({ queryKey: mine("semesters") });
    navigate("/gpa", { replace: true });
  };
  const save = useMutation({
    mutationFn: () =>
      saveSemester({
        id: record?.id,
        seen: record?.updated_at,
        session_start: draft.session,
        level: draft.level,
        semester: draft.semester,
        courses: filled.map((c) => ({
          course_id: c.course_id,
          course_code: c.code,
          course_title: c.title,
          units: Number(c.units),
          grade: c.grade || null,
          counts: c.counts,
        })),
      }),
    onSuccess: done,
  });
  const remove = useMutation({ mutationFn: () => deleteSemester(record!.id), onSuccess: done });

  const thisYear = nowSession ?? new Date().getFullYear();
  const sessions = [...new Set([...Array.from({ length: 6 }, (_, i) => thisYear + 1 - i), ...(setup?.sessions ?? []), draft.session])].sort((a, b) => b - a);
  const levels = [...new Set([...(setup?.levels ?? []), draft.level])].sort();
  const problem =
    filled.length === 0
      ? null
      : missingUnits.length > 0
      ? `Add units for ${missingUnits.map((c) => c.code).join(", ")}`
      : repeated.length > 0
      ? `${repeated.join(", ")} is entered twice`
      : null;

  return (
    <div className="space-y-5 pb-24">
      <PageHeader
        back={{ to: "/gpa", label: "GPA" }}
        title={record ? `${record.level} Level, ${semesterName(record.semester)}` : "Add a semester"}
        action={
          record && (
            <Button variant="ghost" size="sm" onClick={() => setConfirm("delete")}>
              <Trash2 size={16} /> Delete
            </Button>
          )
        }
      />
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <select aria-label="Session" className={`${inputClass} col-span-2 sm:col-span-1`} value={draft.session} onChange={(e) => place({ session: Number(e.target.value) })}>
          {sessions.map((s) => (
            <option key={s} value={s}>
              {sessionName(s)}
            </option>
          ))}
        </select>
        <select aria-label="Level" className={inputClass} value={draft.level} onChange={(e) => place({ level: Number(e.target.value) })}>
          {levels.map((l) => (
            <option key={l} value={l}>
              {l} Level
            </option>
          ))}
        </select>
        <select aria-label="Semester" className={inputClass} value={draft.semester} onChange={(e) => place({ semester: Number(e.target.value) as Semester })}>
          <option value={1}>First Semester</option>
          <option value={2}>Second Semester</option>
        </select>
      </div>

      {calculator.length > 0 && draft.courses.every((c) => c.grade === "") && (
        <p className="text-sm text-text-secondary">
          You have {plural(calculator.length, "course")} in the calculator on this phone.{" "}
          <button type="button" className="font-semibold text-brand-primary hover:underline" onClick={() => update({ courses: calculator })}>
            Use them here
          </button>
        </p>
      )}

      {draft.courses.length === 0 ? (
        <EmptyState title="No courses added" text="Add the courses you took this semester." />
      ) : (
        <List>
          {draft.courses.map((c, i) => (
            <CourseFields
              key={c.key}
              course={c}
              number={i + 1}
              canExclude
              onChange={(change) => setCourse(c.key, change)}
              onRemove={() => update({ courses: draft.courses.filter((x) => x.key !== c.key) })}
            />
          ))}
        </List>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        {offered.length > 0 && (
          <select
            aria-label="Add a course from AcademIQ"
            className={inputClass}
            value=""
            onChange={(e) => {
              const course = offered.find((c) => c.id === e.target.value);
              if (course) update({ courses: [...draft.courses, fromCatalogue(course)] });
            }}
          >
            <option value="">Add from the catalogue</option>
            {offered.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} {c.name}
              </option>
            ))}
          </select>
        )}
        <Button variant="secondary" fullWidth onClick={() => update({ courses: [...draft.courses, emptyCourse()] })} disabled={draft.courses.length >= 30}>
          <Plus size={16} /> Type a course in
        </Button>
      </div>
      <p className="text-xs text-text-muted">Remove any course you didn't take. Untick "Counts in GPA" for one that shouldn't be included.</p>

      {(save.isError || remove.isError) && (
        <p role="alert" className="text-sm text-brand-danger">
          {(save.error ?? remove.error)?.message} Nothing was changed.
        </p>
      )}

      {/* Always in reach while typing */}
      <div className="fixed inset-x-0 bottom-[calc(64px_+_env(safe-area-inset-bottom,0px))] md:bottom-0 z-20 border-t border-bg-border bg-bg-secondary">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-4">
          <div className="flex-1 min-w-0" aria-live="polite">
            <div className="text-lg font-bold text-text-primary tabular-nums leading-6">GPA {formatGpa(total.gpa)}</div>
            <div className="text-xs text-text-secondary truncate">
              {problem ?? `${plural(total.units, "unit")}${total.ungraded ? `, ${total.ungraded} not graded yet` : ""}`}
            </div>
          </div>
          <Button
            onClick={() => (clash && !record ? setConfirm("replace") : save.mutate())}
            loading={save.isPending}
            disabled={save.isPending || filled.length === 0 || !!problem || (!!clash && !!record)}
          >
            Save
          </Button>
        </div>
        {clash && record && (
          <p className="max-w-3xl mx-auto px-4 pb-3 text-xs text-brand-danger">You already have a record for that session, level and semester.</p>
        )}
      </div>

      <ConfirmDialog
        open={confirm === "replace"}
        title="Replace your saved record?"
        message={`You already saved ${sessionName(draft.session)}, ${draft.level} Level, ${semesterName(draft.semester)}. Saving replaces its ${plural(clash?.courses.length ?? 0, "course")}.`}
        confirmLabel="Replace"
        onConfirm={() => {
          setConfirm(null);
          save.mutate();
        }}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        title="Delete this semester?"
        message="Its courses and grades will be removed and your CGPA will change. This can't be undone."
        confirmLabel="Delete"
        tone="danger"
        loading={remove.isPending}
        onConfirm={() => {
          setConfirm(null);
          remove.mutate();
        }}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}

/** Unsaved typing, if it was based on the version that is still saved. */
function loadDraft(key: string, savedAt: string | undefined): Draft | null {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? "null") as { base: string | null; draft: Draft } | null;
    if (!stored || stored.base !== (savedAt ?? null) || !Array.isArray(stored.draft?.courses)) return null;
    return stored.draft;
  } catch {
    return null;
  }
}
