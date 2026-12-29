import { useState } from "react";
import { Bookmark, Check, Flag, X } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReviewQuestion } from "../../../lib/types";
import { classNames } from "../../../lib/utils";
import { setQuestionSaved } from "../../../services/api";
import { mine } from "../../../hooks/queries";
import MathText from "../../../components/ui/MathText";
import ReportSheet from "../../submissions/ReportSheet";

const LABELS = ["A", "B", "C", "D"];

interface Props {
  question: ReviewQuestion;
  number: number;
  /** Hides "your answer" for questions listed without an attempt. */
  showStatus?: boolean;
}

export default function ReviewCard({ question: q, number, showStatus = true }: Props) {
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState(q.saved);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);

  const save = useMutation({
    mutationFn: (next: boolean) => setQuestionSaved(q.id, next),
    onMutate: (next) => setSaved(next),
    onError: (_e, next) => setSaved(!next),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: mine("practice") });
      void queryClient.invalidateQueries({ queryKey: mine("revision", "saved") });
    },
  });

  const [status, statusColor] = q.is_correct
    ? ["Correct", "text-brand-success"]
    : q.selected_index === null
    ? ["Not answered", "text-text-muted"]
    : ["Incorrect", "text-brand-danger"];

  return (
    <article className="rounded-xl border border-bg-border bg-bg-secondary p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3 mb-2 text-sm">
        <span className="text-text-muted">Question {number}</span>
        {showStatus && <span className={classNames("font-semibold", statusColor)}>{status}</span>}
      </div>

      <MathText text={q.question_text} className="block text-base font-semibold text-text-primary leading-[26px]" />

      <ul className="space-y-1.5 mt-3">
        {q.options.map((option, i) => {
          const isAnswer = i === q.correct_index;
          const isPick = i === q.selected_index;
          return (
            <li
              key={i}
              className={classNames(
                "flex items-start gap-3 px-3 py-2 rounded-lg",
                isAnswer ? "bg-brand-success/10" : isPick ? "bg-brand-danger/10" : ""
              )}
            >
              <span
                className={classNames(
                  "shrink-0 w-6 h-6 mt-0.5 rounded-full flex items-center justify-center text-xs font-bold",
                  isAnswer
                    ? "bg-brand-success text-white"
                    : isPick
                    ? "bg-brand-danger text-white"
                    : "bg-bg-tertiary text-text-secondary"
                )}
              >
                {isAnswer ? <Check size={13} /> : isPick ? <X size={13} /> : LABELS[i]}
              </span>
              <span className="flex-1 min-w-0">
                <MathText text={option} className="block text-base leading-6 text-text-primary" />
                {(isAnswer || isPick) && (
                  <span className={classNames("block text-xs font-semibold", isAnswer ? "text-brand-success" : "text-brand-danger")}>
                    {isAnswer && isPick ? "Your answer, correct" : isAnswer ? "Correct answer" : "Your answer"}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      {q.explanation ? (
        <div className="mt-3 pt-3 border-t border-bg-border">
          <div className="text-xs font-semibold text-text-muted mb-1">Why</div>
          <MathText text={q.explanation} className="block text-base leading-[26px] text-text-body" />
        </div>
      ) : (
        <p className="mt-3 text-sm text-text-muted">No explanation yet.</p>
      )}
      {q.updated && (
        <p className="mt-3 text-sm text-text-secondary">This question has been updated since. Your score was not changed.</p>
      )}

      <div className="flex gap-1 mt-3 -ml-2 -mb-1">
        <button
          type="button"
          aria-pressed={saved}
          onClick={() => save.mutate(!saved)}
          disabled={save.isPending}
          className="inline-flex items-center gap-1.5 px-2 min-h-[40px] rounded-lg text-sm font-medium text-text-secondary hover:bg-bg-tertiary transition"
        >
          <Bookmark size={16} className={saved ? "fill-current text-brand-primary" : ""} />
          {saved ? "Saved" : "Save"}
        </button>
        <button
          type="button"
          onClick={() => setReporting(true)}
          disabled={reported}
          className="inline-flex items-center gap-1.5 px-2 min-h-[40px] rounded-lg text-sm font-medium text-text-secondary hover:bg-bg-tertiary transition disabled:hover:bg-transparent"
        >
          <Flag size={16} />
          {reported ? "Reported" : "Report"}
        </button>
      </div>
      {save.isError && (
        <p role="alert" className="text-sm text-brand-danger">
          {save.error.message}
        </p>
      )}
      {reporting && (
        <ReportSheet questionId={q.id} onClose={() => setReporting(false)} onReported={() => setReported(true)} />
      )}
    </article>
  );
}
