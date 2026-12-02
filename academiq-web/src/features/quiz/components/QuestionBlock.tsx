import type { Question } from "../../../lib/types";
import { classNames } from "../../../lib/utils";
import MathText from "../../../components/ui/MathText";

const LABELS = ["A", "B", "C", "D", "E"];

interface Props {
  question: Question;
  index: number;
  total: number;
  selectedIndex: number | undefined;
  onSelect: (optionIndex: number) => void;
}

/**
 * Fills the space between the nav strip and the bottom bar.
 * Phones: question at the top, options at the bottom (thumb zone).
 * Larger screens: the whole block is centred vertically.
 */
export default function QuestionBlock({
  question,
  index,
  total,
  selectedIndex,
  onSelect,
}: Props) {
  return (
    <div className="flex-1 flex flex-col sm:justify-center">
      {/* Question card */}
      <div className="rounded-2xl border border-bg-border bg-bg-secondary px-5 py-5 sm:px-7 sm:py-7">
        <div className="flex items-center justify-between gap-3 mb-3">
          <span className="text-sm font-semibold text-brand-primary">
            Question {index + 1}
            <span className="text-text-muted font-medium"> of {total}</span>
          </span>
          {question.topic_name && (
            <span className="text-xs text-text-muted font-medium truncate max-w-[55%]">
              {question.topic_name}
            </span>
          )}
        </div>

        <MathText
          text={question.question_text}
          className="block text-lg sm:text-xl font-semibold text-text-primary leading-[28px] sm:leading-[30px]"
        />
      </div>

      {/* Grows on phones to push the options down; fixed gap on larger screens */}
      <div className="flex-1 min-h-[20px] sm:flex-none sm:h-6" />

      {/* Options */}
      <div className="space-y-2.5" role="radiogroup" aria-label={`Question ${index + 1} options`}>
        <div className="text-xs font-semibold text-text-muted mb-1">
          {selectedIndex === undefined ? "Choose an answer" : "Tap another option to change"}
        </div>
        {question.options.map((opt, i) => {
          const isSelected = selectedIndex === i;
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelect(i)}
              className={classNames(
                "w-full flex items-start gap-3 px-4 py-3.5 rounded-xl border-2 text-left transition min-h-[56px]",
                isSelected
                  ? "border-brand-primary bg-brand-primary/[0.08]"
                  : "border-bg-border bg-bg-secondary hover:border-brand-primary/40 active:bg-bg-tertiary"
              )}
            >
              <span
                className={classNames(
                  "shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition",
                  isSelected
                    ? "bg-brand-primary text-white"
                    : "bg-bg-tertiary text-text-secondary"
                )}
              >
                {LABELS[i]}
              </span>
              <MathText
                text={opt}
                className="flex-1 min-w-0 block pt-1 text-base leading-6 text-text-primary"
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
