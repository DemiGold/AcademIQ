import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import LoadError from "../components/ui/LoadError";
import { FormError, PageTitle, Pill } from "../components/ui/Kit";
import { btn, btnPrimary, card, input, td, th } from "../lib/ui";
import CourseFormModal from "../features/courses/CourseFormModal";
import { deleteCourse, fetchQuestionCountsByCourse, toggleCourseActive } from "../services/adminService";
import { fetchAllCourses, fetchContentGaps, type ContentGap, type CourseRow } from "../services/platformService";

/** The landing page promises free questions, so fewer than this is worth a warning. */
const FREE_QUESTIONS = 10;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function gaps(g: ContentGap | undefined): string[] {
  if (!g) return [];
  return [
    g.not_placed && "No level or semester",
    g.no_units && "No units",
    g.topics_without_notes > 0 && count(g.topics_without_notes, "chapter without notes", "chapters without notes"),
    g.drafts > 0 && count(g.drafts, "draft question", "draft questions"),
    g.no_topic > 0 && count(g.no_topic, "question without a chapter", "questions without a chapter"),
    g.no_explanation > 0 && `${g.no_explanation} without an explanation`,
    g.free_questions < FREE_QUESTIONS && count(g.free_questions, "free question only", "free questions only"),
  ].filter((x): x is string => !!x);
}

export default function Courses() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [show, setShow] = useState("all");
  const [form, setForm] = useState<{ editing: CourseRow | null } | null>(null);
  const courses = useQuery({ queryKey: ["all-courses"], queryFn: fetchAllCourses });
  const counts = useQuery({ queryKey: ["question-counts"], queryFn: fetchQuestionCountsByCourse });
  const content = useQuery({ queryKey: ["content-gaps"], queryFn: fetchContentGaps });

  const refresh = () => {
    for (const key of ["all-courses", "courses", "content-gaps", "question-counts", "admin-stats"]) void qc.invalidateQueries({ queryKey: [key] });
  };
  const toggle = useMutation({ mutationFn: (c: CourseRow) => toggleCourseActive(c.id, c.is_active), onSuccess: refresh });
  const remove = useMutation({ mutationFn: deleteCourse, onSuccess: refresh });

  const term = search.trim().toLowerCase();
  const rows = courses.data?.filter((c) => {
    const missing = gaps(content.data?.find((g) => g.id === c.id));
    return (
      `${c.code} ${c.name}`.toLowerCase().includes(term) &&
      (show === "all" || (show === "visible" && c.is_active) || (show === "hidden" && !c.is_active) || (show === "gaps" && missing.length > 0))
    );
  });

  const confirmToggle = (c: CourseRow) => {
    if (!c.is_active && c.offerings.length === 0) {
      alert("Choose a level and semester for this course first (Edit).");
      return;
    }
    if (!c.is_active || confirm(`Hide ${c.code} from students?`)) toggle.mutate(c);
  };
  const confirmDelete = (c: CourseRow) => {
    const n = counts.data?.[c.id];
    if (confirm(`Delete ${c.code}?\n\nThis also deletes its chapters, notes and ${n ?? "all its"} questions. It can't be undone. To keep them, hide the course instead.`))
      remove.mutate(c.id);
  };

  return (
    <div className="space-y-5">
      <PageTitle title="Courses" text="What students can study, and who sees it.">
        <button className={btnPrimary} onClick={() => setForm({ editing: null })}>
          <Plus size={16} /> Add course
        </button>
      </PageTitle>
      <div className="flex gap-2 flex-wrap">
        <input className={`${input} flex-1 min-w-[200px]`} type="search" aria-label="Search courses" placeholder="Search by code or title" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className={`${input} !w-auto`} aria-label="Show" value={show} onChange={(e) => setShow(e.target.value)}>
          <option value="all">All courses</option>
          <option value="visible">Visible</option>
          <option value="hidden">Hidden</option>
          <option value="gaps">Needs work</option>
        </select>
      </div>
      <FormError error={toggle.error ?? remove.error} />
      <div className={`${card} overflow-x-auto`}>
        {courses.isLoading ? (
          <p className="p-10 text-center text-sm text-text-secondary">Loading…</p>
        ) : !rows ? (
          <LoadError what="the courses" onRetry={() => void courses.refetch()} retrying={courses.isFetching} />
        ) : rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-text-secondary">No courses match.</p>
        ) : (
          <table className="w-full min-w-[820px]">
            <thead className="border-b border-bg-border">
              <tr>
                <th className={th}>Course</th>
                <th className={th}>Offered to</th>
                <th className={th}>Units</th>
                <th className={th}>Questions</th>
                <th className={th}>Needs work</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody className="divide-y divide-bg-border">
              {rows.map((c) => {
                const missing = gaps(content.data?.find((g) => g.id === c.id));
                return (
                  <tr key={c.id}>
                    <td className={td}>
                      <div className="font-semibold flex items-center gap-2">
                        {c.code} {!c.is_active && <Pill>Hidden</Pill>}
                      </div>
                      <div className="text-text-secondary">{c.name}</div>
                    </td>
                    <td className={`${td} min-w-[150px]`}>
                      {c.offerings.length === 0
                        ? "Nobody yet"
                        : [...c.offerings]
                            .sort((a, b) => a.level - b.level || a.semester - b.semester)
                            .map((o) => `${o.level} Level ${o.semester === 1 ? "first" : "second"}`)
                            .join(", ")}
                      <div className="text-xs text-text-secondary">{c.target_faculties?.length ? c.target_faculties.join(", ") : "All faculties"}</div>
                    </td>
                    <td className={td}>{c.credit_units ?? "-"}</td>
                    <td className={td}>{counts.data ? counts.data[c.id] ?? 0 : "-"}</td>
                    <td className={`${td} text-xs text-text-secondary`}>{content.data ? missing.join(". ") || "Nothing" : "-"}</td>
                    <td className={`${td} whitespace-nowrap text-right`}>
                      <div className="inline-flex gap-1.5">
                        <Link className={btn} to={`/courses/${c.id}`}>
                          Chapters
                        </Link>
                        <button className={btn} onClick={() => confirmToggle(c)} disabled={toggle.isPending}>
                          {c.is_active ? "Hide" : "Show"}
                        </button>
                        <button className={btn} aria-label={`Edit ${c.code}`} onClick={() => setForm({ editing: c })}>
                          <Pencil size={16} />
                        </button>
                        <button className={`${btn} !text-red-600`} aria-label={`Delete ${c.code}`} onClick={() => confirmDelete(c)} disabled={remove.isPending}>
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {form && <CourseFormModal editing={form.editing} onClose={() => setForm(null)} onSaved={refresh} />}
    </div>
  );
}
