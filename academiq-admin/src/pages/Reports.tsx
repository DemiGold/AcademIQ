import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import LoadError from "../components/ui/LoadError";
import History from "../components/ui/History";
import { Dialog, FormError, Pager, PageTitle, Pill } from "../components/ui/Kit";
import { btn, btnPrimary, card, date, input, statusTone, td, th } from "../lib/ui";
import QuestionFormModal from "../features/questions/QuestionFormModal";
import { useDebounced } from "../hooks/useDebounced";
import { fetchCourses, fetchTopics } from "../services/adminService";
import { fetchReportDetail, fetchReports, REPORT_REASONS, REPORT_STATUS, setQuestions, updateReports, type ReportDetail } from "../services/platformService";

const SIZE = 25;
/** This many students with open reports is worth looking at first. A starting guess. */
const MANY = 3;

export default function Reports() {
  const [f, setF] = useState({ status: "open", reason: "", courseId: "", sort: "most" });
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const courses = useQuery({ queryKey: ["courses"], queryFn: fetchCourses });
  const query = { ...f, search: useDebounced(search) };
  const reports = useQuery({
    queryKey: ["question-reports", query, page],
    queryFn: () => fetchReports({ ...query, limit: SIZE, offset: (page - 1) * SIZE }),
    placeholderData: (previous) => previous,
  });
  const set = (change: Partial<typeof f>) => {
    setF((old) => ({ ...old, ...change }));
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <PageTitle title="Question reports" text="One row per question. A question stays published until you change it." />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <input
          className={input}
          type="search"
          aria-label="Search"
          placeholder="Search the question text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select className={input} aria-label="Status" value={f.status} onChange={(e) => set({ status: e.target.value })}>
          <option value="open">Open</option>
          {Object.entries(REPORT_STATUS).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
          <option value="all">All</option>
        </select>
        <select className={input} aria-label="Reason" value={f.reason} onChange={(e) => set({ reason: e.target.value })}>
          <option value="">Any reason</option>
          {Object.entries(REPORT_REASONS).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <select className={input} aria-label="Course" value={f.courseId} onChange={(e) => set({ courseId: e.target.value })}>
          <option value="">All courses</option>
          {courses.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code}
            </option>
          ))}
        </select>
        <select className={input} aria-label="Order" value={f.sort} onChange={(e) => set({ sort: e.target.value })}>
          <option value="most">Most reported first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </div>

      <div className={`${card} overflow-x-auto`}>
        {reports.isError && !reports.data ? (
          <LoadError what="the reports" onRetry={() => void reports.refetch()} retrying={reports.isFetching} />
        ) : !reports.data ? (
          <p className="p-10 text-center text-sm text-text-secondary">Loading…</p>
        ) : reports.data.rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-text-secondary">{f.status === "open" ? "No open reports." : "No reports match."}</p>
        ) : (
          <table className="w-full min-w-[760px]">
            <thead className="border-b border-bg-border">
              <tr>
                <th className={th}>Question</th>
                <th className={th}>Students</th>
                <th className={th}>Reasons</th>
                <th className={th}>Waiting since</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody className="divide-y divide-bg-border">
              {reports.data.rows.map((r) => (
                <tr key={r.question_id}>
                  <td className={td}>
                    <div className="line-clamp-2">{r.question_text}</div>
                    <div className="text-xs text-text-secondary mt-1">
                      {r.course_code}
                      {r.topic_name && `, ${r.topic_name}`}
                    </div>
                  </td>
                  <td className={td}>
                    <span className="font-semibold">{r.students}</span> {r.open > 0 && r.students >= MANY && <Pill tone="bad">Many</Pill>}
                  </td>
                  <td className={`${td} text-text-secondary`}>{r.reasons.map((x) => REPORT_REASONS[x]).join(", ")}</td>
                  <td className={`${td} whitespace-nowrap`}>
                    {date(r.oldest)}
                    <div className="mt-1">{r.open === 0 ? <Pill>Closed</Pill> : r.in_review ? <Pill tone="info">Under review</Pill> : <Pill tone="wait">Pending</Pill>}</div>
                  </td>
                  <td className={`${td} text-right`}>
                    <button className={btn} onClick={() => setOpen(r.question_id)}>
                      Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Pager page={page} size={SIZE} total={reports.data?.total ?? 0} onPage={setPage} />
      {open && <ReportPanel questionId={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function ReportPanel({ questionId, onClose }: { questionId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const detail = useQuery({ queryKey: ["question-report", questionId], queryFn: () => fetchReportDetail(questionId) });
  // The edit form sits on top and guards its own changes, so Escape must not close this panel under it.
  const [editing, setEditing] = useState(false);
  return (
    <Dialog title="Reported question" side wide onClose={() => !editing && onClose()}>
      {detail.data ? (
        <Detail
          d={detail.data}
          editing={editing}
          setEditing={setEditing}
          refresh={() => {
            for (const key of ["question-report", "question-reports", "inbox", "questions"]) void qc.invalidateQueries({ queryKey: [key] });
          }}
        />
      ) : detail.isLoading ? (
        <p className="text-sm text-text-secondary">Loading…</p>
      ) : (
        <LoadError what="this question" onRetry={() => void detail.refetch()} retrying={detail.isFetching} />
      )}
    </Dialog>
  );
}

function Detail({
  d,
  editing,
  setEditing,
  refresh,
}: {
  d: ReportDetail;
  editing: boolean;
  setEditing: (editing: boolean) => void;
  refresh: () => void;
}) {
  const [note, setNote] = useState("");
  const [names, setNames] = useState(false);
  const topics = useQuery({ queryKey: ["topics", d.question.course_id], queryFn: () => fetchTopics(d.question.course_id), enabled: editing });
  const open = d.reports.filter((r) => r.status === "pending" || r.status === "under_review").length;
  const q = d.question;

  const update = useMutation({
    mutationFn: (v: { status: string | null; ids?: string[] }) => updateReports(q.id, v.status, v.ids ? "" : note.trim(), v.ids),
    onSuccess: () => {
      setNote("");
      refresh();
    },
  });
  const publish = useMutation({ mutationFn: () => setQuestions([q.id], { status: q.status === "published" ? "draft" : "published" }), onSuccess: refresh });

  return (
    <div className="space-y-6">
      <section>
        <div className="flex items-center gap-2 text-xs text-text-secondary mb-2">
          {q.course_code}
          {q.topic_name && `, ${q.topic_name}`}
          <Pill tone={q.status === "published" ? "good" : "wait"}>{q.status === "published" ? "Published" : "Draft"}</Pill>
        </div>
        <p className="text-base font-semibold text-text-primary whitespace-pre-wrap">{q.question_text}</p>
        <ol className="mt-3 space-y-1.5">
          {q.options.map((o, i) => (
            <li key={i} className={`text-sm px-3 py-2 rounded-lg ${i === q.correct_index ? "bg-green-50 text-green-800 font-semibold" : "bg-bg-primary text-text-primary"}`}>
              {"ABCD"[i]}. {o}
              {i === q.correct_index && " (marked correct)"}
            </li>
          ))}
        </ol>
        <p className="text-sm text-text-secondary mt-3">{q.explanation || "No explanation."}</p>
        <div className="flex gap-2 mt-4">
          <button className={btnPrimary} onClick={() => setEditing(true)}>
            Edit question
          </button>
          <button className={btn} disabled={publish.isPending} onClick={() => publish.mutate()}>
            {q.status === "published" ? "Unpublish" : "Publish"}
          </button>
        </div>
        <p className="text-xs text-text-secondary mt-2">
          {d.students_answered} students have answered it. Correcting it does not change their past scores.
        </p>
      </section>

      <section>
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-sm font-bold text-text-primary">Reports ({d.reports.length})</h4>
          <button className="text-xs font-semibold text-brand-primary hover:underline py-1" onClick={() => setNames((v) => !v)}>
            {names ? "Hide names" : "Show names"}
          </button>
        </div>
        <ul className="divide-y divide-bg-border border border-bg-border rounded-lg">
          {d.reports.map((r) => (
            <li key={r.id} className="p-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <span className="font-semibold text-text-primary">{REPORT_REASONS[r.reason]}</span>
                <select
                  aria-label="Status of this report"
                  className={`${input} !w-auto !py-1 !min-h-0 text-xs`}
                  value={r.status}
                  disabled={update.isPending}
                  onChange={(e) => update.mutate({ status: e.target.value, ids: [r.id] })}
                >
                  {Object.entries(REPORT_STATUS).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              {r.details && <p className="text-text-primary mt-1 whitespace-pre-wrap">{r.details}</p>}
              <div className="text-xs text-text-secondary mt-1">
                {date(r.created_at)}
                {names && `, ${r.student}`} <Pill tone={statusTone(r.status)}>{REPORT_STATUS[r.status]}</Pill>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h4 className="text-sm font-bold text-text-primary">{open > 0 ? `Close ${open} open ${open === 1 ? "report" : "reports"}` : "Add a note"}</h4>
        <textarea className={input} rows={2} maxLength={1000} aria-label="Internal note" placeholder="Internal note. Students never see it." value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="flex gap-2 flex-wrap">
          {open > 0 && (
            <>
              <button className={btnPrimary} disabled={update.isPending} onClick={() => update.mutate({ status: "resolved" })}>
                Mark resolved
              </button>
              <button className={btn} disabled={update.isPending} onClick={() => update.mutate({ status: "under_review" })}>
                Under review
              </button>
              <button className={btn} disabled={update.isPending} onClick={() => update.mutate({ status: "dismissed" })}>
                Dismiss
              </button>
            </>
          )}
          <button className={btn} disabled={update.isPending || !note.trim()} onClick={() => update.mutate({ status: null })}>
            Save note only
          </button>
        </div>
        <FormError error={update.error ?? publish.error} />
      </section>

      <section>
        <h4 className="text-sm font-bold text-text-primary mb-3">History</h4>
        <History
          events={d.events}
          describe={(e) =>
            e.action === "edited" ? "Question edited" : e.action === "status" ? `${e.details.reports} marked ${REPORT_STATUS[String(e.details.to)]?.toLowerCase()}` : "Note"
          }
        />
      </section>

      {editing && topics.data && (
        <QuestionFormModal
          editing={{ ...q, topics: null, courses: null }}
          courseId={q.course_id}
          topics={topics.data}
          onClose={() => setEditing(false)}
          onSaved={refresh}
        />
      )}
      {editing && topics.isError && <LoadError what="the chapters" onRetry={() => void topics.refetch()} retrying={topics.isFetching} />}
    </div>
  );
}
