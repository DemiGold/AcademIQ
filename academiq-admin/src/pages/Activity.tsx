import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import LoadError from "../components/ui/LoadError";
import { Pager, PageTitle } from "../components/ui/Kit";
import { card, dateTime, input, td, th } from "../lib/ui";
import { fetchActivity, type ActivityRow } from "../services/platformService";

const SIZE = 50;
const KINDS: Record<string, string> = {
  "": "Everything",
  premium: "Premium",
  tokens: "Tokens",
  user: "Students",
  courses: "Courses",
  course_offerings: "Where courses are offered",
  topics: "Chapters and notes",
  questions: "Questions",
  academic: "Sessions and levels",
};
const ACTIONS: Record<string, string> = {
  "premium.extend": "Extended premium",
  "premium.end": "Ended premium",
  "premium.set": "Set premium date",
  "tokens.create": "Created",
  "tokens.delete": "Deleted token",
  "user.username": "Changed username",
};
const VERBS: Record<string, string> = { insert: "Added", update: "Changed", delete: "Deleted" };

function describe(a: ActivityRow): string {
  if (ACTIONS[a.action]) return ACTIONS[a.action];
  const [table, verb] = a.action.split(".");
  return `${VERBS[verb] ?? verb} ${(KINDS[table] ?? table.replace(/_/g, " ")).toLowerCase()}`;
}

export default function Activity() {
  const [kind, setKind] = useState("");
  const [page, setPage] = useState(1);
  const activity = useQuery({
    queryKey: ["activity", kind, page],
    queryFn: () => fetchActivity(kind, SIZE, (page - 1) * SIZE),
    placeholderData: (previous) => previous,
  });
  return (
    <div className="space-y-5">
      <PageTitle title="Activity" text="What admins changed. It can't be edited." />
      <select
        className={`${input} !w-auto`}
        aria-label="Kind"
        value={kind}
        onChange={(e) => {
          setKind(e.target.value);
          setPage(1);
        }}
      >
        {Object.entries(KINDS).map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <div className={`${card} overflow-x-auto`}>
        {activity.isError && !activity.data ? (
          <LoadError what="the activity" onRetry={() => void activity.refetch()} retrying={activity.isFetching} />
        ) : !activity.data ? (
          <p className="p-10 text-center text-sm text-text-secondary">Loading…</p>
        ) : activity.data.rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-text-secondary">Nothing recorded yet.</p>
        ) : (
          <table className="w-full min-w-[640px]">
            <thead className="border-b border-bg-border">
              <tr>
                <th className={th}>When</th>
                <th className={th}>Who</th>
                <th className={th}>What</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-bg-border">
              {activity.data.rows.map((a) => (
                <tr key={a.id}>
                  <td className={`${td} whitespace-nowrap text-text-secondary`}>{dateTime(a.created_at)}</td>
                  <td className={td}>{a.actor}</td>
                  <td className={td}>
                    <span className="font-semibold">{describe(a)}</span> {a.summary}
                    {typeof a.details.reason === "string" && <div className="text-text-secondary">Reason: {a.details.reason}</div>}
                    {typeof a.details.days === "number" && a.details.days > 0 && <div className="text-text-secondary">{a.details.days} days</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Pager page={page} size={SIZE} total={activity.data?.total ?? 0} onPage={setPage} />
    </div>
  );
}
