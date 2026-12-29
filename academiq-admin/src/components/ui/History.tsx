import type { HistoryEvent } from "../../services/platformService";
import { dateTime } from "../../lib/ui";

/** What happened to a report or request, newest first. */
export default function History({ events, describe }: { events: HistoryEvent[]; describe: (e: HistoryEvent) => string }) {
  if (events.length === 0) return <p className="text-sm text-text-secondary">Nothing yet.</p>;
  return (
    <ol className="space-y-3">
      {events.map((e) => {
        const before = e.details.before as Record<string, unknown> | undefined;
        const after = e.details.after as Record<string, unknown> | undefined;
        return (
          <li key={e.id} className="text-sm border-l-2 border-bg-border pl-3">
            <div className="text-text-primary font-medium">{describe(e)}</div>
            {e.note && <p className="text-text-primary whitespace-pre-wrap mt-0.5">{e.note}</p>}
            {before && after && (
              <dl className="mt-1 text-xs text-text-secondary space-y-1">
                {Object.keys(after)
                  .filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]))
                  .map((k) => (
                    <div key={k}>
                      <dt className="font-semibold">{k.replace(/_/g, " ")}</dt>
                      <dd className="line-through break-words">{show(k, before[k])}</dd>
                      <dd className="break-words">{show(k, after[k])}</dd>
                    </div>
                  ))}
              </dl>
            )}
            <div className="text-xs text-text-secondary mt-0.5">
              {e.actor}, {dateTime(e.created_at)}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function show(key: string, value: unknown): string {
  if (key === "correct_index") return "ABCD"[value as number];
  if (Array.isArray(value)) return value.map((v, i) => `${"ABCD"[i]}. ${v}`).join("  ");
  return value ? String(value) : "(empty)";
}
