import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import LoadError from "../components/ui/LoadError";
import { FormError, PageTitle, Pill } from "../components/ui/Kit";
import { btn, btnPrimary, card, input, semesterName, sessionName, td, th } from "../lib/ui";
import { activateTerm, addSession, fetchAllCourses, fetchLevels, fetchTerms, setLevelActive, updateTerm, type Term } from "../services/platformService";

export default function Academics() {
  const qc = useQueryClient();
  const terms = useQuery({ queryKey: ["terms"], queryFn: fetchTerms });
  const levels = useQuery({ queryKey: ["levels"], queryFn: fetchLevels });
  const courses = useQuery({ queryKey: ["all-courses"], queryFn: fetchAllCourses });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["terms"] });
    void qc.invalidateQueries({ queryKey: ["levels"] });
  };

  const next = Math.max(new Date().getFullYear() - 1, ...(terms.data ?? []).map((t) => t.session_start)) + 1;
  const add = useMutation({ mutationFn: () => addSession(next), onSuccess: refresh });
  const activate = useMutation({ mutationFn: activateTerm, onSuccess: refresh });
  const level = useMutation({ mutationFn: (l: { level: number; on: boolean }) => setLevelActive(l.level, l.on), onSuccess: refresh });

  const count = (l: number, semester?: number) =>
    courses.data?.filter((c) => c.is_active && c.offerings.some((o) => o.is_available && o.level === l && (!semester || o.semester === semester))).length ?? 0;

  const confirmActivate = (t: Term) => {
    const ready = (levels.data ?? []).filter((l) => l.is_active).map((l) => `${l.level} Level: ${count(l.level, t.semester)} visible courses`);
    if (
      confirm(
        `Make ${sessionName(t.session_start)}, ${semesterName(t.semester)} Semester the current one?\n\n${ready.join("\n")}\n\nStudents see this semester first. In a new session they are asked to confirm their level. No student is moved up automatically.`
      )
    )
      activate.mutate(t.id);
  };

  return (
    <div className="space-y-6">
      <PageTitle title="Academics" text="Which session, semester and levels students see.">
        <button className={btnPrimary} onClick={() => add.mutate()} disabled={add.isPending || !terms.data}>
          Add {sessionName(next)}
        </button>
      </PageTitle>
      <FormError error={add.error ?? activate.error ?? level.error} />

      <section className={`${card} overflow-x-auto`}>
        {terms.isLoading ? (
          <p className="p-10 text-center text-sm text-text-secondary">Loading…</p>
        ) : !terms.data ? (
          <LoadError what="the sessions" onRetry={() => void terms.refetch()} retrying={terms.isFetching} />
        ) : (
          <table className="w-full min-w-[640px]">
            <thead className="border-b border-bg-border">
              <tr>
                <th className={th}>Session</th>
                <th className={th}>Semester</th>
                <th className={th}>Starts</th>
                <th className={th}>Ends</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody className="divide-y divide-bg-border">
              {terms.data.map((t) => (
                <TermRow key={t.id} term={t} onSaved={refresh} onActivate={() => confirmActivate(t)} busy={activate.isPending} />
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <h3 className="text-base font-bold text-text-primary mb-1">Levels</h3>
        <p className="text-sm text-text-secondary mb-3">Students can choose a level only while it is open. Closing one deletes nothing.</p>
        <div className={`${card} divide-y divide-bg-border`}>
          {!levels.data ? (
            levels.isLoading ? (
              <p className="p-6 text-sm text-text-secondary">Loading…</p>
            ) : (
              <LoadError what="the levels" onRetry={() => void levels.refetch()} retrying={levels.isFetching} />
            )
          ) : (
            levels.data.map((l) => (
              <label key={l.level} className="flex items-center gap-4 px-4 py-3 cursor-pointer">
                <input
                  type="checkbox"
                  className="w-5 h-5 accent-brand-primary"
                  checked={l.is_active}
                  disabled={level.isPending}
                  onChange={(e) => level.mutate({ level: l.level, on: e.target.checked })}
                />
                <span className="text-sm font-semibold text-text-primary flex-1">{l.level} Level</span>
                <span className="text-sm text-text-secondary">{count(l.level)} visible courses</span>
              </label>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

function TermRow({ term, onSaved, onActivate, busy }: { term: Term; onSaved: () => void; onActivate: () => void; busy: boolean }) {
  const [starts, setStarts] = useState(term.starts_on ?? "");
  const [ends, setEnds] = useState(term.ends_on ?? "");
  const changed = starts !== (term.starts_on ?? "") || ends !== (term.ends_on ?? "");
  const wrong = !!starts && !!ends && ends < starts;
  const save = useMutation({ mutationFn: () => updateTerm(term.id, { starts_on: starts || null, ends_on: ends || null }), onSuccess: onSaved });
  const name = `${sessionName(term.session_start)} ${semesterName(term.semester)}`;
  return (
    <tr>
      <td className={`${td} font-semibold`}>{sessionName(term.session_start)}</td>
      <td className={td}>{semesterName(term.semester)}</td>
      <td className={td}>
        <input type="date" aria-label={`${name} starts`} className={input} value={starts} onChange={(e) => setStarts(e.target.value)} />
      </td>
      <td className={td}>
        <input type="date" aria-label={`${name} ends`} className={input} value={ends} onChange={(e) => setEnds(e.target.value)} />
        {wrong && <p className="text-xs text-red-600 mt-1">Ends before it starts</p>}
        {save.isError && <p className="text-xs text-red-600 mt-1">{save.error.message}</p>}
      </td>
      <td className={`${td} text-right whitespace-nowrap`}>
        {changed ? (
          <button className={btn} disabled={wrong || save.isPending} onClick={() => save.mutate()}>
            Save dates
          </button>
        ) : term.is_active ? (
          <Pill tone="good">Current</Pill>
        ) : (
          <button className={btn} onClick={onActivate} disabled={busy}>
            Make current
          </button>
        )}
      </td>
    </tr>
  );
}
