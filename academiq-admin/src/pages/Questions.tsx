import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Pencil, Plus, Trash2, Upload } from "lucide-react";
import LoadError from "../components/ui/LoadError";
import { FormError, Pager, PageTitle, Pill } from "../components/ui/Kit";
import { btn, btnPrimary, card, input, td, th } from "../lib/ui";
import BulkUploadModal from "../features/questions/BulkUploadModal";
import QuestionFormModal from "../features/questions/QuestionFormModal";
import { useDebounced } from "../hooks/useDebounced";
import { downloadCsv, fetchAllRows } from "../lib/csv";
import { deleteQuestion, fetchCourses, fetchQuestions, fetchTopics, type QuestionRow } from "../services/adminService";
import { setQuestions } from "../services/platformService";

const SIZE = 25;
const LABELS = ["A", "B", "C", "D"];

export default function Questions() {
  const qc = useQueryClient();
  const [course, setCourse] = useState("");
  const [filters, setFilters] = useState({ topicId: "", status: "all", only: "" });
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [form, setForm] = useState<{ editing: QuestionRow | null } | null>(null);
  const [importing, setImporting] = useState(false);

  const courses = useQuery({ queryKey: ["courses"], queryFn: fetchCourses });
  const courseId = course || courses.data?.[0]?.id || "";
  const topics = useQuery({ queryKey: ["topics", courseId], queryFn: () => fetchTopics(courseId), enabled: !!courseId });
  const query = { courseId, ...filters, search: useDebounced(search) };
  const questions = useQuery({
    queryKey: ["questions", query, page],
    queryFn: () => fetchQuestions({ ...query, page, pageSize: SIZE }),
    enabled: !!courseId,
    placeholderData: (previous) => previous,
  });

  const refresh = () => {
    for (const key of ["questions", "content-gaps", "question-counts", "course-topics", "question-report"]) void qc.invalidateQueries({ queryKey: [key] });
  };
  const change = useMutation({
    mutationFn: (c: { status?: "draft" | "published"; is_free?: boolean }) => setQuestions(selected, c),
    onSuccess: () => {
      setSelected([]);
      refresh();
    },
  });
  const remove = useMutation({ mutationFn: deleteQuestion, onSuccess: refresh });
  const exporting = useMutation({
    mutationFn: async () => {
      const rows = await fetchAllRows((limit, offset) => fetchQuestions({ ...query, page: offset / limit + 1, pageSize: limit }), 500);
      // The same columns the import reads, so a file can be edited and added elsewhere.
      downloadCsv(
        `questions-${courses.data?.find((c) => c.id === courseId)?.code ?? ""}`,
        rows.map((q) => ({
          question_text: q.question_text,
          optA: q.options[0],
          optB: q.options[1],
          optC: q.options[2],
          optD: q.options[3],
          correct_index: q.correct_index,
          explanation: q.explanation,
          academic_session: q.academic_session,
          semester: q.semester,
          institution: q.institution,
          is_free: q.is_free,
          status: q.status,
          topic_name: q.topics?.name,
        }))
      );
    },
  });

  const reset = () => {
    setPage(1);
    setSelected([]);
  };
  const filter = (f: Partial<typeof filters>) => {
    setFilters((old) => ({ ...old, ...f }));
    reset();
  };
  const rows = questions.data?.rows ?? [];
  const allSelected = rows.length > 0 && rows.every((q) => selected.includes(q.id));

  return (
    <div className="space-y-5">
      <PageTitle title="Questions" text={questions.data ? `${questions.data.total} match these filters` : undefined}>
        <button className={btn} disabled={!questions.data?.total || exporting.isPending} onClick={() => exporting.mutate()}>
          <Download size={16} /> {exporting.isPending ? "Exporting…" : "Export"}
        </button>
        <button className={btn} disabled={!courseId || !topics.data} onClick={() => setImporting(true)}>
          <Upload size={16} /> Import CSV
        </button>
        <button className={btnPrimary} disabled={!courseId || !topics.data} onClick={() => setForm({ editing: null })}>
          <Plus size={16} /> Add question
        </button>
      </PageTitle>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <input
          className={`${input} sm:col-span-2 lg:col-span-1`}
          type="search"
          aria-label="Search questions"
          placeholder="Search the question text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            reset();
          }}
        />
        <select
          className={input}
          aria-label="Course"
          value={courseId}
          onChange={(e) => {
            setCourse(e.target.value);
            filter({ topicId: "" });
          }}
        >
          {courses.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code}
            </option>
          ))}
        </select>
        <select className={input} aria-label="Chapter" value={filters.topicId} onChange={(e) => filter({ topicId: e.target.value })}>
          <option value="">All chapters</option>
          {topics.data?.map((t, i) => (
            <option key={t.id} value={t.id}>
              {i + 1}. {t.name}
            </option>
          ))}
        </select>
        <select className={input} aria-label="Status" value={filters.status} onChange={(e) => filter({ status: e.target.value })}>
          <option value="all">Any status</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
        </select>
        <select className={input} aria-label="Only show" value={filters.only} onChange={(e) => filter({ only: e.target.value })}>
          <option value="">Everything</option>
          <option value="free">Free questions</option>
          <option value="no_topic">Without a chapter</option>
          <option value="no_explanation">Without an explanation</option>
        </select>
      </div>

      {selected.length > 0 && (
        <div className={`${card} p-3 flex items-center gap-2 flex-wrap`}>
          <span className="text-sm font-semibold text-text-primary mr-2">{selected.length} selected</span>
          <button className={btn} disabled={change.isPending} onClick={() => change.mutate({ status: "published" })}>
            Publish
          </button>
          <button className={btn} disabled={change.isPending} onClick={() => change.mutate({ status: "draft" })}>
            Unpublish
          </button>
          <button className={btn} disabled={change.isPending} onClick={() => change.mutate({ is_free: true })}>
            Make free
          </button>
          <button className={btn} disabled={change.isPending} onClick={() => change.mutate({ is_free: false })}>
            Make premium
          </button>
          <button className={btn} onClick={() => setSelected([])}>
            Clear
          </button>
        </div>
      )}
      <FormError error={change.error ?? remove.error ?? exporting.error} />

      <div className={`${card} overflow-x-auto ${questions.isPlaceholderData ? "opacity-60" : ""}`}>
        {courses.isError && !courses.data ? (
          <LoadError what="the courses" onRetry={() => void courses.refetch()} retrying={courses.isFetching} />
        ) : courses.data?.length === 0 ? (
          <p className="p-10 text-center text-sm text-text-secondary">Add a course first.</p>
        ) : questions.isError && !questions.data ? (
          <LoadError what="the questions" onRetry={() => void questions.refetch()} retrying={questions.isFetching} />
        ) : !questions.data ? (
          <p className="p-10 text-center text-sm text-text-secondary">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-text-secondary">No questions match.</p>
        ) : (
          <table className="w-full min-w-[760px]">
            <thead className="border-b border-bg-border">
              <tr>
                <th className={`${th} w-10`}>
                  <input
                    type="checkbox"
                    aria-label="Select every question on this page"
                    className="w-4 h-4 accent-brand-primary"
                    checked={allSelected}
                    onChange={() => setSelected(allSelected ? [] : rows.map((q) => q.id))}
                  />
                </th>
                <th className={th}>Question</th>
                <th className={th}>Chapter</th>
                <th className={th}>Status</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody className="divide-y divide-bg-border">
              {rows.map((q) => (
                <tr key={q.id}>
                  <td className={td}>
                    <input
                      type="checkbox"
                      aria-label={`Select ${q.question_text.slice(0, 40)}`}
                      className="w-4 h-4 accent-brand-primary"
                      checked={selected.includes(q.id)}
                      onChange={() => setSelected((s) => (s.includes(q.id) ? s.filter((id) => id !== q.id) : [...s, q.id]))}
                    />
                  </td>
                  <td className={td}>
                    <div className="line-clamp-2">{q.question_text}</div>
                    <div className="text-xs text-text-secondary mt-1 line-clamp-1">
                      {LABELS[q.correct_index]}. {q.options[q.correct_index]}
                    </div>
                  </td>
                  <td className={`${td} text-text-secondary max-w-[200px]`}>{q.topics?.name ?? "None"}</td>
                  <td className={td}>
                    <div className="flex gap-1 flex-wrap">
                      <Pill tone={q.status === "published" ? "good" : "wait"}>{q.status === "published" ? "Published" : "Draft"}</Pill>
                      {q.is_free && <Pill tone="info">Free</Pill>}
                    </div>
                  </td>
                  <td className={`${td} whitespace-nowrap text-right`}>
                    <button className="p-2 rounded-lg hover:bg-bg-tertiary text-text-secondary" aria-label="Edit question" onClick={() => setForm({ editing: q })}>
                      <Pencil size={16} />
                    </button>
                    <button
                      className="p-2 rounded-lg hover:bg-red-50 text-red-600"
                      aria-label="Delete question"
                      onClick={() => confirm(`Delete this question?\n\n"${q.question_text.slice(0, 100)}"`) && remove.mutate(q.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Pager
        page={page}
        size={SIZE}
        total={questions.data?.total ?? 0}
        onPage={(p) => {
          setPage(p);
          setSelected([]);
        }}
      />

      {form && (
        <QuestionFormModal editing={form.editing} courseId={courseId} topics={topics.data ?? []} onClose={() => setForm(null)} onSaved={refresh} />
      )}
      <BulkUploadModal open={importing} courseId={courseId} topics={topics.data ?? []} onClose={() => setImporting(false)} onSaved={refresh} />
    </div>
  );
}
