import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { useUnsavedChanges } from "../../hooks/useUnsavedChanges";
import { useQuery } from "@tanstack/react-query";
import { fetchLevels, saveCourse, type CourseRow, type Semester } from "../../services/platformService";

interface Props {
  onClose: () => void;
  onSaved: () => void;
  editing: CourseRow | null;
}

const FACULTIES = [
  "Science",
  "Management Sciences",
  "Engineering",
] as const;

const startPlaces = (course: CourseRow | null) => (course?.offerings ?? []).map((o) => `${o.level}-${o.semester}`);

/** Render only while open: the form starts from `editing` each time it mounts. */
export default function CourseFormModal({ onClose, onSaved, editing }: Props) {
  const [code, setCode] = useState(editing?.code ?? "");
  const [name, setName] = useState(editing?.name ?? "");
  const [targetFaculties, setTargetFaculties] = useState<string[]>(
    editing?.target_faculties ?? []
  );
  const [units, setUnits] = useState(editing?.credit_units?.toString() ?? "");
  const [mockQuestions, setMockQuestions] = useState(editing?.mock_questions?.toString() ?? "");
  const [mockMinutes, setMockMinutes] = useState(editing?.mock_minutes?.toString() ?? "");
  // New courses start hidden, so nobody sees one before it has content.
  const [visible, setVisible] = useState(editing?.is_active ?? false);
  const [places, setPlaces] = useState<string[]>(() => startPlaces(editing));
  const levels = useQuery({ queryKey: ["levels"], queryFn: fetchLevels });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changed =
    code !== (editing?.code ?? "") ||
    name !== (editing?.name ?? "") ||
    [...targetFaculties].sort().join() !== [...(editing?.target_faculties ?? [])].sort().join() ||
    units !== (editing?.credit_units?.toString() ?? "") ||
    mockQuestions !== (editing?.mock_questions?.toString() ?? "") ||
    mockMinutes !== (editing?.mock_minutes?.toString() ?? "") ||
    visible !== (editing?.is_active ?? false) ||
    [...places].sort().join() !== startPlaces(editing).sort().join();
  const requestClose = useUnsavedChanges(changed, onClose);

  const toggleFaculty = (f: string) => {
    setTargetFaculties((prev) =>
      prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]
    );
  };

  const isUniversal = targetFaculties.length === 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanCode = code.trim().toUpperCase();
    const cleanName = name.trim();

    if (!cleanCode) return setError("Course code is required.");
    if (!/^[A-Z]{2,4}\d{3}$/.test(cleanCode))
      return setError("Code format looks off. Expected like MTH102, GST112.");
    if (!cleanName) return setError("Course name is required.");
    if (units !== "" && !(Number(units) >= 0 && Number(units) <= 12)) return setError("Units must be between 0 and 12.");
    if ((mockQuestions === "") !== (mockMinutes === ""))
      return setError("A mock exam needs both a number of questions and minutes. Leave both empty for none.");
    if (mockQuestions !== "" && !(Number(mockQuestions) >= 1 && Number(mockQuestions) <= 200))
      return setError("A mock exam can have 1 to 200 questions.");
    if (mockMinutes !== "" && !(Number(mockMinutes) >= 1 && Number(mockMinutes) <= 300))
      return setError("A mock exam can last 1 to 300 minutes.");
    if (visible && places.length === 0)
      return setError("Choose at least one level and semester, or students won't see this course.");

    setSaving(true);
    try {
      await saveCourse(editing?.id ?? null, {
        code: cleanCode,
        name: cleanName,
        target_faculties: targetFaculties,
        is_active: visible,
        credit_units: units === "" ? null : Number(units),
        mock_questions: mockQuestions === "" ? null : Number(mockQuestions),
        mock_minutes: mockMinutes === "" ? null : Number(mockMinutes),
        offerings: places.map((p) => {
          const [level, semester] = p.split("-").map(Number);
          return { level, semester: semester as Semester, is_available: true };
        }),
      });
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 !m-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={saving ? undefined : requestClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-bg-border">
          <div>
            <h3 className="text-base font-bold text-text-primary">
              {editing ? "Edit Course" : "New Course"}
            </h3>
            <p className="text-xs text-text-muted mt-0.5">
              {editing
                ? "Update course details below."
                : "Add a new course to the platform."}
            </p>
          </div>
          <button
            onClick={requestClose}
            disabled={saving}
            aria-label="Close"
            className="p-2 rounded-lg hover:bg-bg-tertiary text-text-muted transition"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5">
              Course Code
            </label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="MTH102"
              maxLength={10}
              className="w-full px-3 py-2.5 rounded-lg border border-bg-border focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/10 text-sm transition font-mono uppercase"
            />
            <p className="text-xs text-text-muted mt-1">
              Format: 2–4 letters + 3 digits. Example: <code>MTH102</code>, <code>GST112</code>.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5">
              Course Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Elementary Mathematics II"
              className="w-full px-3 py-2.5 rounded-lg border border-bg-border focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/10 text-sm transition"
            />
          </div>

          <fieldset>
            <legend className="block text-xs font-semibold text-text-secondary mb-1.5">Offered to</legend>
            <table className="w-full text-sm">
              <tbody>
                {(levels.data ?? [])
                  .filter((l) => l.is_active || places.some((p) => p.startsWith(`${l.level}-`)))
                  .map((l) => (
                    <tr key={l.level}>
                      <td className="py-1.5 font-medium text-text-primary">{l.level} Level</td>
                      {([1, 2] as const).map((semester) => {
                        const key = `${l.level}-${semester}`;
                        return (
                          <td key={semester} className="py-1.5">
                            <label className="flex items-center gap-2 cursor-pointer min-h-[32px]">
                              <input
                                type="checkbox"
                                className="w-4 h-4 accent-brand-primary"
                                checked={places.includes(key)}
                                onChange={() => setPlaces((p) => (p.includes(key) ? p.filter((x) => x !== key) : [...p, key]))}
                              />
                              {semester === 1 ? "First" : "Second"} Semester
                            </label>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
              </tbody>
            </table>
            {levels.isError && <p className="text-xs text-red-600">Couldn't load the levels. Close this and try again.</p>}
            <p className="text-xs text-text-secondary mt-1">Tick another level to open a carry-over course to it.</p>
          </fieldset>

          <div className="grid grid-cols-3 gap-3">
            {(
              [
                ["Units", units, setUnits],
                ["Mock questions", mockQuestions, setMockQuestions],
                ["Mock minutes", mockMinutes, setMockMinutes],
              ] as const
            ).map(([label, value, set]) => (
              <label key={label} className="block">
                <span className="block text-xs font-semibold text-text-secondary mb-1.5">{label}</span>
                <input
                  inputMode="numeric"
                  value={value}
                  onChange={(e) => set(e.target.value.replace(/\D/g, "").slice(0, 3))}
                  className="w-full px-3 py-2.5 rounded-lg border border-bg-border focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/10 text-sm"
                />
              </label>
            ))}
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-semibold text-text-secondary">
                Target Audience
              </label>
              {isUniversal && (
                <span className="text-xs font-bold uppercase px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                  Universal
                </span>
              )}
            </div>
            <div className="space-y-1.5">
              {FACULTIES.map((f) => (
                <label
                  key={f}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-lg border border-bg-border hover:border-brand-primary/30 cursor-pointer transition"
                >
                  <input
                    type="checkbox"
                    checked={targetFaculties.includes(f)}
                    onChange={() => toggleFaculty(f)}
                    className="w-4 h-4 accent-brand-primary"
                  />
                  <span className="text-sm text-text-primary">Faculty of {f}</span>
                </label>
              ))}
            </div>
            <p className="text-xs text-text-muted mt-2">
              Leave all unchecked to make the course visible to every student.
              Check two or more to share the course across faculties.
            </p>
          </div>

          <label className="flex items-center gap-2.5 text-sm font-medium text-text-primary cursor-pointer">
            <input type="checkbox" className="w-5 h-5 accent-brand-primary" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
            Visible to students
          </label>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={requestClose}
              disabled={saving}
              className="px-4 py-2.5 rounded-lg border border-bg-border text-text-secondary text-sm font-semibold hover:bg-bg-tertiary transition disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#1A5276] to-[#2E86C1] text-white text-sm font-semibold hover:opacity-95 transition disabled:opacity-60 shadow-sm shadow-blue-500/20"
            >
              {saving ? "Saving…" : editing ? "Update Course" : "Create Course"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}