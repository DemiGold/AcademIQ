import { Check, X, Lightbulb } from "lucide-react";
import type { Question } from "../../../lib/types";
import { classNames } from "../../../lib/utils";
import MathText from "../../../components/ui/MathText";

const LABELS = ["A", "B", "C", "D", "E"];

interface Props {
  question: Question;
  index: number;
  selectedIndex: number | null;
}

const STATUS = {
  correct: { label: "Correct", chip: "bg-brand-success/10 text-brand-success" },
  wrong: { label: "Wrong", chip: "bg-brand-danger/10 text-brand-danger" },
  unanswered: { label: "Skipped", chip: "bg-bg-tertiary text-text-secondary" },
} as const;

export default function ReviewCard({ question, index, selectedIndex }: Props) {
  const isUnanswered = selectedIndex === null;
  const isCorrect = selectedIndex === question.correct_index;
  const status = isUnanswered ? "unanswered" : isCorrect ? "correct" : "wrong";

  return (
    <div className="rounded-xl border border-bg-border bg-bg-primary p-4 sm:p-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-2.5">
        <span className="text-xs font-semibold text-text-muted">
          Question {index + 1}
        </span>
        <span
          className={classNames(
            "text-xs font-semibold px-2 py-0.5 rounded-full",
            STATUS[status].chip
          )}
        >
          {STATUS[status].label}
        </span>
      </div>

      <MathText
        text={question.question_text}
        className="block text-base sm:text-[17px] sm:leading-[27px] font-semibold text-text-primary leading-[26px]"
      />

      {/* Options */}
      <div className="space-y-2 mt-4">
        {question.options.map((opt, i) => {
          const isCorrectOption = i === question.correct_index;
          const isSelectedOption = i === selectedIndex;
          const isWrongPick = isSelectedOption && !isCorrectOption;

          return (
            <div
              key={i}
              className={classNames(
                "flex items-start gap-3 px-3 py-2.5 rounded-lg border",
                isCorrectOption
                  ? "border-brand-success/50 bg-brand-success/[0.07]"
                  : isWrongPick
                  ? "border-brand-danger/50 bg-brand-danger/[0.07]"
                  : "border-bg-border bg-bg-secondary"
              )}
            >
              <span
                className={classNames(
                  "shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold",
                  isCorrectOption
                    ? "bg-brand-success text-white"
                    : isWrongPick
                    ? "bg-brand-danger text-white"
                    : "bg-bg-tertiary text-text-secondary"
                )}
              >
                {isCorrectOption ? <Check size={14} /> : isWrongPick ? <X size={14} /> : LABELS[i]}
              </span>
              <div className="flex-1 min-w-0 pt-0.5">
                <MathText
                  text={opt}
                  className="block text-[15px] leading-[23px] sm:text-base sm:leading-6 text-text-primary"
                />
                {(isSelectedOption || isCorrectOption) && (
                  <div
                    className={classNames(
                      "text-xs font-semibold mt-1",
                      isCorrectOption ? "text-brand-success" : "text-brand-danger"
                    )}
                  >
                    {isCorrectOption && !isSelectedOption ? "Correct answer" : "Your answer"}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Explanation */}
      {question.explanation ? (
        <div className="mt-4 rounded-lg bg-bg-tertiary px-4 py-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-text-secondary mb-1.5">
            <Lightbulb size={14} className="text-brand-warning" />
            Explanation
          </div>
          <MathText
            text={question.explanation}
            className="block text-[15px] leading-[24px] sm:text-base sm:leading-[26px] text-text-body"
          />
        </div>
      ) : (
        <p className="mt-4 text-sm text-text-muted">No explanation for this question.</p>
      )}
    </div>
  );
}
