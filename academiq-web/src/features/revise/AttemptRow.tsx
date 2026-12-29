import { Row } from "../../components/ui/Page";
import { chapterName, formatDate, plural } from "../../lib/utils";
import type { AttemptRow as Attempt } from "../../lib/types";
import { modeName } from "../quiz/modes";

export default function AttemptRow({ attempt: a }: { attempt: Attempt }) {
  const what = a.topic_name ? chapterName(a.topic_name) : modeName(a.mode);
  return (
    <Row
      to={a.done ? `/attempts/${a.id}` : undefined}
      title={
        <>
          {a.course_code} <span className="font-normal text-text-secondary">{what}</span>
        </>
      }
      detail={
        a.done
          ? `${formatDate(a.created_at)} · ${a.correct_count} of ${a.total_questions} correct`
          : `${formatDate(a.created_at)} · ${plural(a.total_questions, "question")}, not handed in`
      }
      end={a.done && <span className="text-base font-semibold text-text-primary tabular-nums shrink-0">{a.score_percent}%</span>}
    />
  );
}
