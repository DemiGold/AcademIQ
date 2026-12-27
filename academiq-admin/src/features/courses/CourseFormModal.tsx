import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { useUnsavedChanges } from "../../hooks/useUnsavedChanges";
import {
  createCourse,
  updateCourse,
  type CourseRow,
} from "../../services/adminService";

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

/** Render only while open: the form starts from `editing` each time it mounts. */
export default function CourseFormModal({ onClose, onSaved, editing }: Props) {
  const [code, setCode] = useState(editing?.code ?? "");
  const [name, setName] = useState(editing?.name ?? "");
  const [targetFaculties, setTargetFaculties] = useState<string[]>(
    editing?.target_faculties ?? []
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changed =
    code !== (editing?.code ?? "") ||
    name !== (editing?.name ?? "") ||
    [...targetFaculties].sort().join() !== [...(editing?.target_faculties ?? [])].sort().join();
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

    setSaving(true);
    try {
      if (editing) {
        await updateCourse(editing.id, {
          code: cleanCode,
          name: cleanName,
          target_faculties: targetFaculties,
        });
      } else {
        await createCourse(cleanCode, cleanName, targetFaculties);
      }
      onSaved();
      onClose();
    } catch (err) {
      const msg = (err as Error).message;
      if (msg.includes("duplicate key") || msg.includes("unique")) {
        setError(`Course code "${cleanCode}" already exists.`);
      } else {
        setError(msg);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={saving ? undefined : requestClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-md"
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
            <p className="text-[11px] text-text-muted mt-1">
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

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-semibold text-text-secondary">
                Target Audience
              </label>
              {isUniversal && (
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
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
            <p className="text-[11px] text-text-muted mt-2">
              Leave all unchecked to make the course visible to every student.
              Check two or more to share the course across faculties.
            </p>
          </div>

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