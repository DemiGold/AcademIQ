import { ProgressBar, Row } from "../../components/ui/Page";
import { plural } from "../../lib/utils";
import type { Course } from "../../lib/types";

export default function CourseRow({ course: c }: { course: Course }) {
  const facts = [
    c.credit_units !== null && plural(c.credit_units, "unit"),
    plural(c.topics, "chapter"),
    plural(c.available_questions, "question"),
  ].filter(Boolean);
  return (
    <Row
      to={`/courses/${c.code}`}
      title={
        <>
          {c.code} <span className="font-normal text-text-secondary">{c.name}</span>
        </>
      }
      detail={
        <>
          {facts.join(" · ")}
          {c.topics_read > 0 && (
            <span className="block mt-2">
              <ProgressBar value={c.topics_read} total={c.topics} label={`${c.code} chapters read`} />
            </span>
          )}
        </>
      }
      end={
        c.topics_read > 0 && (
          <span className="text-xs text-text-muted tabular-nums shrink-0">
            {c.topics_read}/{c.topics} read
          </span>
        )
      }
    />
  );
}
