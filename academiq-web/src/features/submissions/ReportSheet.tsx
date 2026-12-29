import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Sheet from "../../components/ui/Sheet";
import Button from "../../components/ui/Button";
import { Field, inputClass } from "../../components/ui/Page";
import { reportQuestion } from "../../services/api";
import { mine } from "../../hooks/queries";
import { classNames } from "../../lib/utils";
import type { ReportReason } from "../../lib/types";
import { REPORT_REASONS } from "./labels";

/** Tells an admin about a problem with a question. Never changes the question. */
export default function ReportSheet({
  questionId,
  onClose,
  onReported,
}: {
  questionId: string;
  onClose: () => void;
  onReported: () => void;
}) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const needsDetails = reason === "other" && details.trim().length < 5;

  const send = useMutation({
    mutationFn: () => reportQuestion(questionId, reason!, details.trim()),
    onSuccess: () => {
      onReported();
      void queryClient.invalidateQueries({ queryKey: mine("submissions") });
    },
  });

  if (send.isSuccess) {
    return (
      <Sheet title={send.data === "received" ? "Thank you" : "Already reported"} onClose={onClose}>
        <p className="text-base text-text-secondary mb-5">
          {send.data === "received"
            ? "We'll check this question. You can follow it in Profile."
            : "You've already reported this question. We're still checking it."}
        </p>
        <Button fullWidth onClick={onClose}>
          Done
        </Button>
      </Sheet>
    );
  }

  return (
    <Sheet title="What's wrong with it?" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (reason && !needsDetails) send.mutate();
        }}
      >
        <div role="radiogroup" aria-label="What's wrong with it?" className="grid grid-cols-2 gap-2 mb-4">
          {(Object.keys(REPORT_REASONS) as ReportReason[]).map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={reason === r}
              onClick={() => setReason(r)}
              className={classNames(
                "px-3 py-2 min-h-[48px] rounded-lg border text-sm font-medium text-left transition",
                reason === r
                  ? "border-brand-primary bg-brand-primary/10 text-brand-primary"
                  : "border-bg-border text-text-primary hover:border-brand-primary/40"
              )}
            >
              {REPORT_REASONS[r]}
            </button>
          ))}
        </div>
        <Field label="Tell us more" hint={reason === "other" ? "required" : "optional"}>
          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            maxLength={500}
            rows={3}
            className={inputClass}
          />
        </Field>
        {send.isError && (
          <p role="alert" className="text-sm text-brand-danger mt-3">
            {send.error.message}
          </p>
        )}
        <Button type="submit" fullWidth className="mt-4" loading={send.isPending} disabled={!reason || needsDetails || send.isPending}>
          Send report
        </Button>
      </form>
    </Sheet>
  );
}
