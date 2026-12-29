import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import LoadError from "../components/ui/LoadError";
import History from "../components/ui/History";
import { Dialog, FormError, Labelled, Pager, PageTitle, Pill } from "../components/ui/Kit";
import { btn, btnPrimary, card, date, input, semesterName, statusTone, td, th } from "../lib/ui";
import { useDebounced } from "../hooks/useDebounced";
import {
  createCourseFromRequest,
  fetchLevels,
  fetchRequestDetail,
  fetchRequests,
  mergeRequests,
  REQUEST_STATUS,
  updateRequest,
  type RequestDetail,
} from "../services/platformService";

const SIZE = 25;
const LONG_WAIT_DAYS = 30;
const OPEN = ["pending", "under_review", "approved"];

export default function Requests() {
  const [f, setF] = useState({ status: "open", department: "", level: "", semester: "", sort: "most" });
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const levels = useQuery({ queryKey: ["levels"], queryFn: fetchLevels });
  const query = { ...f, search: useDebounced(search) };
  const requests = useQuery({
    queryKey: ["course-requests", query, page],
    queryFn: () => fetchRequests({ ...query, limit: SIZE, offset: (page - 1) * SIZE }),
    placeholderData: (previous) => previous,
  });
  const set = (change: Partial<typeof f>) => {
    setF((old) => ({ ...old, ...change }));
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <PageTitle title="Course requests" text="One row per course. The same code is grouped automatically." />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <input
          className={input}
          type="search"
          aria-label="Search"
          placeholder="Code or title"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select className={input} aria-label="Status" value={f.status} onChange={(e) => set({ status: e.target.value })}>
          <option value="open">Open</option>
          {Object.entries(REQUEST_STATUS).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
          <option value="all">All</option>
        </select>
        <select className={input} aria-label="Department" value={f.department} onChange={(e) => set({ department: e.target.value })}>
          <option value="">All departments</option>
          {requests.data?.departments.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <select className={input} aria-label="Level" value={f.level} onChange={(e) => set({ level: e.target.value })}>
          <option value="">All levels</option>
          {levels.data
            ?.filter((l) => l.is_active)
            .map((l) => (
              <option key={l.level} value={l.level}>
                {l.level} Level
              </option>
            ))}
        </select>
        <select className={input} aria-label="Semester" value={f.semester} onChange={(e) => set({ semester: e.target.value })}>
          <option value="">Both semesters</option>
          <option value="1">First</option>
          <option value="2">Second</option>
        </select>
        <select className={input} aria-label="Order" value={f.sort} onChange={(e) => set({ sort: e.target.value })}>
          <option value="most">Most requested</option>
          <option value="oldest">Longest waiting</option>
        </select>
      </div>
      <div className={`${card} overflow-x-auto`}>
        {requests.isError && !requests.data ? (
          <LoadError what="the requests" onRetry={() => void requests.refetch()} retrying={requests.isFetching} />
        ) : !requests.data ? (
          <p className="p-10 text-center text-sm text-text-secondary">Loading…</p>
        ) : requests.data.rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-text-secondary">{f.status === "open" ? "No open requests." : "No requests match."}</p>
        ) : (
          <table className="w-full min-w-[760px]">
            <thead className="border-b border-bg-border">
              <tr>
                <th className={th}>Course</th>
                <th className={th}>Students</th>
                <th className={th}>For</th>
                <th className={th}>Asked</th>
                <th className={th}>Status</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody className="divide-y divide-bg-border">
              {requests.data.rows.map((r) => (
                <tr key={r.id}>
                  <td className={td}>
                    <div className="font-semibold">{r.code ?? "No code"}</div>
                    <div className="text-text-secondary">{r.title}</div>
                    {r.existing_course && !r.course_id && <Pill tone="info">Course exists, not open to them</Pill>}
                  </td>
                  <td className={`${td} font-semibold`}>{r.students}</td>
                  <td className={`${td} text-text-secondary`}>
                    {r.levels.join(", ")} Level, {r.semesters.map(semesterName).join(" and ")}
                    <div className="text-xs">{r.departments.slice(0, 3).join(", ")}{r.departments.length > 3 && ` and ${r.departments.length - 3} more`}</div>
                  </td>
                  <td className={`${td} whitespace-nowrap`}>
                    {date(r.created_at)}
                    {OPEN.includes(r.status) && now - Date.parse(r.created_at) > LONG_WAIT_DAYS * 86_400_000 && (
                      <div className="mt-1">
                        <Pill tone="bad">Over {LONG_WAIT_DAYS} days</Pill>
                      </div>
                    )}
                  </td>
                  <td className={td}>
                    <Pill tone={statusTone(r.status)}>{REQUEST_STATUS[r.status]}</Pill>
                  </td>
                  <td className={`${td} text-right`}>
                    <button className={btn} onClick={() => setOpen(r.id)}>
                      Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Pager page={page} size={SIZE} total={requests.data?.total ?? 0} onPage={setPage} />
      {open && <RequestPanel key={open} id={open} onClose={() => setOpen(null)} onOpen={setOpen} />}
    </div>
  );
}

function RequestPanel({ id, onClose, onOpen }: { id: string; onClose: () => void; onOpen: (id: string) => void }) {
  const qc = useQueryClient();
  const detail = useQuery({ queryKey: ["course-request", id], queryFn: () => fetchRequestDetail(id) });
  return (
    <Dialog title="Course request" side wide onClose={onClose}>
      {detail.data ? (
        <Detail
          key={detail.data.status}
          d={detail.data}
          onOpen={onOpen}
          refresh={() => {
            for (const key of ["course-request", "course-requests", "inbox", "all-courses"]) void qc.invalidateQueries({ queryKey: [key] });
          }}
        />
      ) : detail.isLoading ? (
        <p className="text-sm text-text-secondary">Loading…</p>
      ) : (
        <LoadError what="this request" onRetry={() => void detail.refetch()} retrying={detail.isFetching} />
      )}
    </Dialog>
  );
}

function Detail({ d, refresh, onOpen }: { d: RequestDetail; refresh: () => void; onOpen: (id: string) => void }) {
  const [status, setStatus] = useState(d.status);
  const [message, setMessage] = useState(d.student_message ?? "");
  const [note, setNote] = useState("");
  const update = useMutation({
    mutationFn: () => updateRequest(d.id, status !== d.status || message.trim() !== (d.student_message ?? "") ? status : null, note.trim(), message.trim()),
    onSuccess: () => {
      setNote("");
      refresh();
    },
  });
  const merge = useMutation({
    mutationFn: (into: string) => mergeRequests(d.id, into).then(() => into),
    onSuccess: (into) => {
      refresh();
      onOpen(into);
    },
  });
  const changed = status !== d.status || message.trim() !== (d.student_message ?? "") || !!note.trim();

  return (
    <div className="space-y-6">
      <section>
        <h4 className="text-lg font-bold text-text-primary">
          {d.code ?? "No code"} {d.title}
        </h4>
        <div className="mt-1">
          <Pill tone={statusTone(d.status)}>{REQUEST_STATUS[d.status]}</Pill>
        </div>
        {d.same_code_course && !d.course && (
          <p className="text-sm text-text-secondary mt-2">
            A course with this code already exists but isn't open to these students. You may only need to change its levels or faculties in{" "}
            <Link to="/courses" className="font-semibold text-brand-primary hover:underline">
              Courses
            </Link>
            .
          </p>
        )}
      </section>

      <section>
        <h4 className="text-sm font-bold text-text-primary mb-2">Asked by {d.requests.length}</h4>
        <ul className="divide-y divide-bg-border border border-bg-border rounded-lg max-h-64 overflow-y-auto">
          {d.requests.map((r) => (
            <li key={r.id} className="p-3 text-sm">
              <div className="font-semibold text-text-primary">
                {r.code_entered ? `${r.code_entered} ` : ""}
                {r.title}
              </div>
              <div className="text-text-secondary">
                {r.level} Level, {semesterName(r.semester)} Semester, {r.department}
              </div>
              {r.details && <p className="text-text-primary mt-1 whitespace-pre-wrap">{r.details}</p>}
              <div className="text-xs text-text-secondary mt-1">
                {r.student}, {date(r.created_at)}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {d.similar.length > 0 && (
        <section>
          <h4 className="text-sm font-bold text-text-primary mb-2">Possibly the same course</h4>
          <ul className="space-y-2">
            {d.similar.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 text-sm">
                <span>
                  {s.code ?? "No code"} {s.title}
                </span>
                <button
                  className={btn}
                  disabled={merge.isPending}
                  onClick={() => confirm(`Move these ${d.requests.length} requests into "${s.code ?? ""} ${s.title}"? This can't be undone.`) && merge.mutate(s.id)}
                >
                  Merge into this
                </button>
              </li>
            ))}
          </ul>
          <FormError error={merge.error} />
        </section>
      )}

      {d.course ? (
        <section>
          <h4 className="text-sm font-bold text-text-primary mb-2">Course: {d.course.code}</h4>
          <ul className="text-sm text-text-secondary space-y-1">
            <li>{d.course.is_active ? "Visible to students" : "Hidden from students"}</li>
            <li>
              {d.course.topics} chapters, {d.course.notes} with notes
            </li>
            <li>{d.course.questions} published questions</li>
          </ul>
          <div className="flex gap-2 mt-3">
            <Link className={btn} to={`/courses/${d.course.id}`}>
              Chapters and notes
            </Link>
            <Link className={btn} to="/courses">
              Course settings
            </Link>
          </div>
          <p className="text-xs text-text-secondary mt-2">Mark the request Added once the course is visible and has questions or notes.</p>
        </section>
      ) : (
        d.status === "approved" && <CreateCourse d={d} onDone={refresh} />
      )}

      <section className="space-y-3">
        <h4 className="text-sm font-bold text-text-primary">Update</h4>
        <Labelled label="Status">
          <select className={input} value={status} onChange={(e) => setStatus(e.target.value)}>
            {Object.entries(REQUEST_STATUS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Labelled>
        <Labelled label={`Message to students (${status === "rejected" ? "required" : "optional"})`}>
          <textarea className={input} rows={2} maxLength={300} value={message} onChange={(e) => setMessage(e.target.value)} />
        </Labelled>
        <Labelled label="Internal note (students never see it)">
          <textarea className={input} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
        </Labelled>
        <FormError error={update.error} />
        <button className={btnPrimary} disabled={!changed || update.isPending || (status === "rejected" && !message.trim())} onClick={() => update.mutate()}>
          {status !== d.status ? `Save and tell ${d.requests.length} ${d.requests.length === 1 ? "student" : "students"}` : "Save"}
        </button>
      </section>

      <section>
        <h4 className="text-sm font-bold text-text-primary mb-3">History</h4>
        <History
          events={d.events}
          describe={(e) =>
            ({
              status: `Changed to ${REQUEST_STATUS[String(e.details.to)]}`,
              merged: `Merged with ${e.details.code ?? ""} ${e.details.title}`,
              duplicate: "Same student had asked twice",
              course: e.details.created ? `Created ${e.details.code}, hidden` : `Linked to ${e.details.code}`,
            })[e.action] ?? "Note"
          }
        />
      </section>
    </div>
  );
}

function CreateCourse({ d, onDone }: { d: RequestDetail; onDone: () => void }) {
  const [form, setForm] = useState({
    code: d.code ?? "",
    name: d.title,
    level: d.requests[0]?.level ?? 100,
    semester: d.requests[0]?.semester ?? 1,
    units: "",
  });
  const create = useMutation({
    mutationFn: () => createCourseFromRequest(d.id, { ...form, units: form.units ? Number(form.units) : null }),
    onSuccess: onDone,
  });
  return (
    <form
      className="space-y-3 border border-bg-border rounded-lg p-4"
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate();
      }}
    >
      <h4 className="text-sm font-bold text-text-primary">Create the course</h4>
      <p className="text-sm text-text-secondary">Check these against the official course list. The course starts hidden.</p>
      <div className="grid grid-cols-2 gap-3">
        <Labelled label="Code">
          <input className={input} required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
        </Labelled>
        <Labelled label="Units">
          <input className={input} inputMode="numeric" value={form.units} onChange={(e) => setForm({ ...form, units: e.target.value.replace(/\D/g, "").slice(0, 2) })} />
        </Labelled>
      </div>
      <Labelled label="Title">
        <input className={input} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </Labelled>
      <p className="text-sm text-text-secondary">
        Offered to {form.level} Level, {semesterName(form.semester)} Semester. You can add more places afterwards.
      </p>
      <FormError error={create.error} />
      <button className={btnPrimary} disabled={create.isPending}>
        Create hidden course
      </button>
    </form>
  );
}
