import { Trash2 } from "lucide-react";
import { GPA_RULES, GRADES, type Grade } from "../../lib/gpa";
import type { DraftCourse } from "./draftCourse";
import { inputClass } from "../../components/ui/Page";

/** One course line, shared by the public calculator and saved semesters. */
export default function CourseFields({
  course: c,
  number,
  onChange,
  onRemove,
  canExclude = false,
}: {
  course: DraftCourse;
  number: number;
  onChange: (change: Partial<DraftCourse>) => void;
  onRemove: () => void;
  canExclude?: boolean;
}) {
  return (
    <div className="px-3 py-3 sm:px-4">
      <div className="grid grid-cols-[minmax(0,1fr)_64px_76px_40px] gap-2 items-center">
        <input
          aria-label={`Course ${number} code`}
          placeholder="Code"
          value={c.code}
          maxLength={15}
          onChange={(e) => onChange({ code: e.target.value.toUpperCase(), course_id: null, title: null })}
          className={`${inputClass} font-semibold`}
        />
        <input
          aria-label={`Course ${number} units`}
          placeholder="Units"
          inputMode="numeric"
          value={c.units}
          onChange={(e) => {
            const units = e.target.value.replace(/\D/g, "").slice(0, 2);
            onChange({ units: Number(units) > 12 ? "12" : units });
          }}
          className={`${inputClass} !px-2 text-center`}
        />
        <select
          aria-label={`Course ${number} grade`}
          value={c.grade}
          onChange={(e) => onChange({ grade: e.target.value as Grade | "" })}
          className={`${inputClass} !px-2`}
        >
          <option value="">Grade</option>
          {GRADES.map((g) => (
            <option key={g} value={g}>
              {g} ({GPA_RULES.points[g]})
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${c.code || `course ${number}`}`}
          className="h-11 flex items-center justify-center rounded-lg text-text-muted hover:text-brand-danger hover:bg-brand-danger/10 transition"
        >
          <Trash2 size={18} />
        </button>
      </div>
      {(c.title || canExclude) && (
        <div className="flex items-center justify-between gap-3 mt-1 min-h-[28px] text-xs text-text-muted">
          <span className="truncate">{c.title}</span>
          {canExclude && (
            <label className="inline-flex items-center gap-1.5 shrink-0 py-1">
              <input
                type="checkbox"
                checked={c.counts}
                onChange={(e) => onChange({ counts: e.target.checked })}
                className="w-4 h-4 accent-brand-primary"
              />
              Counts in GPA
            </label>
          )}
        </div>
      )}
    </div>
  );
}
