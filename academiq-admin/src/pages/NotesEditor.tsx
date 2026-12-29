import { useDeferredValue, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import LoadError from "../components/ui/LoadError";
import MarkdownPreview from "../components/ui/MarkdownPreview";
import { FormError, PageTitle } from "../components/ui/Kit";
import { btn, btnPrimary, card } from "../lib/ui";
import { useUnsavedChanges } from "../hooks/useUnsavedChanges";
import { updateTopicSummary } from "../services/adminService";
import { fetchCourseTopics, type TopicRow } from "../services/platformService";

export default function NotesEditor() {
  const { courseId = "", topicId = "" } = useParams();
  const topics = useQuery({ queryKey: ["course-topics", courseId], queryFn: () => fetchCourseTopics(courseId) });
  const topic = topics.data?.find((t) => t.id === topicId);
  if (topics.isLoading) return <p className="text-sm text-text-secondary">Loading…</p>;
  if (!topics.data) return <LoadError what="this chapter" onRetry={() => void topics.refetch()} retrying={topics.isFetching} />;
  if (!topic) return <p className="text-sm text-text-secondary">This chapter no longer exists.</p>;
  return <Editor key={topic.id} courseId={courseId} topic={topic} />;
}

function Editor({ courseId, topic }: { courseId: string; topic: TopicRow }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const draftKey = `academiq-notes-draft:${topic.id}`;
  const [saved, setSaved] = useState(topic.summary ?? "");
  const [text, setText] = useState(saved);
  const [draft, setDraft] = useState<string | null>(() => {
    const kept = localStorage.getItem(draftKey);
    return kept !== null && kept !== (topic.summary ?? "") ? kept : null;
  });
  const [tab, setTab] = useState<"write" | "preview">("write");
  const preview = useDeferredValue(text);
  const changed = text !== saved;
  const leave = useUnsavedChanges(changed, () => {
    localStorage.removeItem(draftKey);
    navigate(`/courses/${courseId}`);
  });

  // Kept in this browser while typing, so a crash or a closed tab loses nothing.
  useEffect(() => {
    if (!changed) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(draftKey, text);
      } catch {
        // Storage full: saving still works, there is just no safety copy.
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [changed, draftKey, text]);

  const save = useMutation({
    mutationFn: async (value: string) => {
      await updateTopicSummary(topic.id, value.trim() || null);
      return value;
    },
    onSuccess: (value) => {
      setSaved(value);
      localStorage.removeItem(draftKey);
      void qc.invalidateQueries({ queryKey: ["course-topics", courseId] });
    },
  });

  return (
    <div className="space-y-4">
      <button type="button" onClick={leave} className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-text-primary">
        <ArrowLeft size={16} /> Chapters
      </button>
      <PageTitle title={topic.name} text={changed ? "Unsaved changes" : "Saved"}>
        <button className={btnPrimary} disabled={!changed || save.isPending} onClick={() => save.mutate(text)}>
          {save.isPending ? "Saving…" : "Save notes"}
        </button>
      </PageTitle>
      <FormError error={save.error} />
      {draft !== null && (
        <div className={`${card} p-4 flex items-center justify-between gap-3 flex-wrap`}>
          <p className="text-sm text-text-primary">This browser has notes for this chapter that were never saved.</p>
          <div className="flex gap-2">
            <button
              className={btn}
              onClick={() => {
                localStorage.removeItem(draftKey);
                setDraft(null);
              }}
            >
              Discard them
            </button>
            <button
              className={btnPrimary}
              onClick={() => {
                setText(draft);
                setDraft(null);
              }}
            >
              Restore them
            </button>
          </div>
        </div>
      )}
      <div className="flex gap-2 lg:hidden">
        {(["write", "preview"] as const).map((t) => (
          <button key={t} className={tab === t ? btnPrimary : btn} onClick={() => setTab(t)}>
            {t === "write" ? "Write" : "Preview"}
          </button>
        ))}
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <textarea
          aria-label="Study notes"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"Write in Markdown.\n\n## Heading\n**bold**, - lists, | tables |\nFormulas: $x^2 + y^2$"}
          className={`${tab === "write" ? "block" : "hidden"} lg:block w-full h-[calc(100vh-280px)] min-h-[360px] p-4 rounded-xl border border-bg-border bg-white font-mono text-sm leading-6 focus:outline-none focus:border-brand-primary resize-none`}
        />
        <div className={`${tab === "preview" ? "block" : "hidden"} lg:block ${card} p-6 h-[calc(100vh-280px)] min-h-[360px] overflow-y-auto`}>
          <MarkdownPreview content={preview} emptyText="The preview appears here." />
        </div>
      </div>
    </div>
  );
}
