import { useState } from "react";
import type { ReviewQuestion } from "../../../lib/types";
import Button from "../../../components/ui/Button";
import { Segmented } from "../../../components/ui/Page";
import ReviewCard from "./ReviewCard";

type Filter = "revise" | "all" | "correct";
const PAGE = 20;

/** The answers of one attempt. Opens on the questions worth looking at. */
export default function AnswerReview({ questions }: { questions: ReviewQuestion[] }) {
  const missed = questions.filter((q) => !q.is_correct).length;
  const [filter, setFilter] = useState<Filter>(missed > 0 ? "revise" : "all");
  const [shown, setShown] = useState(PAGE);

  const list = questions
    .map((question, i) => ({ question, number: i + 1 }))
    .filter(({ question }) => filter === "all" || (filter === "correct") === question.is_correct);

  return (
    <div className="space-y-3">
      <Segmented
        label="Which answers to show"
        value={filter}
        onChange={(f) => {
          setFilter(f);
          setShown(PAGE);
        }}
        options={[
          { value: "revise", label: `To revise ${missed}` },
          { value: "all", label: `All ${questions.length}` },
          { value: "correct", label: `Correct ${questions.length - missed}` },
        ]}
      />
      {list.length === 0 && (
        <p className="text-sm text-text-secondary text-center py-8">
          {filter === "revise" ? "Nothing to revise. Every answer was correct." : "No correct answers this time."}
        </p>
      )}
      {list.slice(0, shown).map(({ question, number }) => (
        <ReviewCard key={question.id} question={question} number={number} />
      ))}
      {list.length > shown && (
        <Button variant="secondary" fullWidth onClick={() => setShown((n) => n + PAGE)}>
          Show {Math.min(PAGE, list.length - shown)} more
        </Button>
      )}
    </div>
  );
}
