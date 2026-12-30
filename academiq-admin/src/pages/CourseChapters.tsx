import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowLeft, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import LoadError from "../components/ui/LoadError";
import { FormError, PageTitle, Pill } from "../components/ui/Kit";
import { btn, btnPrimary, card, input } from "../lib/ui";
import { createTopic, deleteTopic, renameTopic } from "../services/adminService";
import { fetchAllCourses, fetchCourseTopics, reorderTopics, type TopicRow } from "../services/platformService";

/** The chapters of one course, in the order students read them. */
export default function CourseChapters() {
  const { courseId = "" } = useParams();
  const qc = useQueryClient();
  const course = useQuery({ queryKey: ["all-courses"], queryFn: fetchAllCourses }).data?.find((c) => c.id === courseId);
  const topics = useQuery({ queryKey: ["course-topics", courseId], queryFn: () => fetchCourseTopics(courseId) });
  const [name, setName] = useState("");
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["topics"] });
    return qc.invalidateQueries({ queryKey: ["course-topics", courseId] });
  };

  const add = useMutation({
    mutationFn: () => createTopic(courseId, name),
    onSuccess: () => {
      setName("");
      return refresh();
    },
  });
  const rename = useMutation({ mutationFn: (t: { id: string; name: string }) => renameTopic(t.id, t.name), onSuccess: refresh });
  const remove = useMutation({ mutationFn: deleteTopic, onSuccess: refresh });
  const order = useMutation({ mutationFn: (ids: string[]) => reorderTopics(courseId, ids), onSettled: refresh });

  const list = topics.data ?? [];
  const move = (i: number, by: number) => {
    const ids = list.map((t) => t.id);
    [ids[i], ids[i + by]] = [ids[i + by], ids[i]];
    order.mutate(ids);
  };
  const askRename = (t: TopicRow) => {
    const next = prompt("Chapter name", t.name)?.trim();
    if (next && next !== t.name) rename.mutate({ id: t.id, name: next });
  };
  const askDelete = (t: TopicRow) => {
    const lost = [t.summary && "its study notes", "students' reading progress"].filter(Boolean).join(" and ");
    const kept = t.questions ? ` Its ${t.questions} questions stay, without a chapter.` : "";
    if (confirm(`Delete "${t.name}"?\n\nThis removes ${lost}.${kept} This can't be undone.`)) remove.mutate(t.id);
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <Link to="/courses" className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-text-primary">
        <ArrowLeft size={16} /> Courses
      </Link>
      <PageTitle title={course ? `${course.code} chapters` : "Chapters"} text={course?.name} />
      <form
        className="flex gap-2"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (name.trim()) add.mutate();
        }}
      >
        <input className={input} aria-label="New chapter name" placeholder="New chapter name" value={name} onChange={(e) => setName(e.target.value)} />
        <button className={btnPrimary} disabled={!name.trim() || add.isPending}>
          <Plus size={16} /> Add
        </button>
      </form>
      <p className="text-sm text-text-secondary">Chapters are numbered by their place in this list. Use the arrows to move them.</p>
      <FormError error={add.error ?? rename.error ?? remove.error ?? order.error} />

      <div className={card}>
        {topics.isLoading ? (
          <p className="p-10 text-center text-sm text-text-secondary">Loading…</p>
        ) : !topics.data ? (
          <LoadError what="the chapters" onRetry={() => void topics.refetch()} retrying={topics.isFetching} />
        ) : list.length === 0 ? (
          <p className="p-10 text-center text-sm text-text-secondary">No chapters yet. Add the first one above.</p>
        ) : (
          <ol className="divide-y divide-bg-border">
            {list.map((t, i) => (
              <li key={t.id} className="flex items-center gap-3 px-4 py-3 flex-wrap sm:flex-nowrap">
                <div className="flex shrink-0">
                  <button className="p-2 rounded-lg hover:bg-bg-tertiary disabled:opacity-25" aria-label={`Move ${t.name} up`} disabled={i === 0 || order.isPending} onClick={() => move(i, -1)}>
                    <ArrowUp size={16} />
                  </button>
                  <button className="p-2 rounded-lg hover:bg-bg-tertiary disabled:opacity-25" aria-label={`Move ${t.name} down`} disabled={i === list.length - 1 || order.isPending} onClick={() => move(i, 1)}>
                    <ArrowDown size={16} />
                  </button>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-text-primary">
                    <span className="text-text-muted tabular-nums">{i + 1}.</span> {t.name}
                  </div>
                  <div className="text-xs text-text-secondary mt-0.5 flex items-center gap-2">
                    {t.questions} questions {!t.summary?.trim() && <Pill tone="wait">No notes</Pill>}
                  </div>
                </div>
                <Link to={`/courses/${courseId}/chapters/${t.id}`} className={btn}>
                  Notes
                </Link>
                <button className="p-2 rounded-lg hover:bg-bg-tertiary text-text-secondary" aria-label={`Rename ${t.name}`} onClick={() => askRename(t)}>
                  <Pencil size={16} />
                </button>
                <button className="p-2 rounded-lg hover:bg-red-50 text-red-600" aria-label={`Delete ${t.name}`} onClick={() => askDelete(t)}>
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
