import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import LoadError from "../components/ui/LoadError";
import { Dialog, FormError, Labelled, Pager, PageTitle, Pill } from "../components/ui/Kit";
import { btn, btnPrimary, card, date, input, td, th } from "../lib/ui";
import { useDebounced } from "../hooks/useDebounced";
import { useUnsavedChanges } from "../hooks/useUnsavedChanges";
import { downloadCsv, fetchAllRows } from "../lib/csv";
import { adminUpdateUsername } from "../services/adminService";
import { extendPremium, fetchLevels, searchUsers, type UserRow } from "../services/platformService";

const SIZE = 50;

export default function Users() {
  const qc = useQueryClient();
  const [filters, setFilters] = useState({ filter: "all", level: "" });
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<UserRow | null>(null);
  const [now] = useState(() => Date.now());
  const levels = useQuery({ queryKey: ["levels"], queryFn: fetchLevels });
  const query = { ...filters, search: useDebounced(search.trim()) };
  const users = useQuery({
    queryKey: ["admin-users", query, page],
    queryFn: () => searchUsers({ ...query, limit: SIZE, offset: (page - 1) * SIZE }),
    placeholderData: (previous) => previous,
  });
  const exporting = useMutation({
    mutationFn: async () => {
      const rows = await fetchAllRows((limit, offset) => searchUsers({ ...query, limit, offset }), 1000);
      downloadCsv(
        "students",
        rows.map((u) => ({
          name: u.full_name,
          email: u.email,
          phone: u.phone,
          student_id: u.student_id,
          level: u.current_level,
          faculty: u.faculty,
          department: u.department,
          premium_until: u.premium_expires_at,
          joined: u.created_at,
        }))
      );
    },
  });
  const isPremium = (u: UserRow) => !!u.premium_expires_at && Date.parse(u.premium_expires_at) > now;
  const set = (change: Partial<typeof filters>) => {
    setFilters((f) => ({ ...f, ...change }));
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <PageTitle title="Students" text={users.data ? `${users.data.total} match` : undefined}>
        <button className={btn} disabled={!users.data?.total || exporting.isPending} onClick={() => exporting.mutate()}>
          <Download size={16} /> {exporting.isPending ? "Exporting…" : "Export"}
        </button>
      </PageTitle>
      <div className="grid gap-2 sm:grid-cols-3">
        <input
          className={input}
          type="search"
          aria-label="Search students"
          placeholder="Name, email or student ID"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select className={input} aria-label="Access" value={filters.filter} onChange={(e) => set({ filter: e.target.value })}>
          <option value="all">Everyone</option>
          <option value="premium">Premium students</option>
          <option value="free">Free students</option>
          <option value="admin">Admins</option>
        </select>
        <select className={input} aria-label="Level" value={filters.level} onChange={(e) => set({ level: e.target.value })}>
          <option value="">All levels</option>
          {levels.data?.map((l) => (
            <option key={l.level} value={l.level}>
              {l.level} Level
            </option>
          ))}
        </select>
      </div>
      <FormError error={exporting.error} />
      <div className={`${card} overflow-x-auto`}>
        {users.isError && !users.data ? (
          <LoadError what="the students" onRetry={() => void users.refetch()} retrying={users.isFetching} />
        ) : !users.data ? (
          <p className="p-10 text-center text-sm text-text-secondary">Loading…</p>
        ) : users.data.rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-text-secondary">Nobody matches.</p>
        ) : (
          <table className="w-full min-w-[820px]">
            <thead className="border-b border-bg-border">
              <tr>
                <th className={th}>Name</th>
                <th className={th}>Student ID</th>
                <th className={th}>Studying</th>
                <th className={th}>Access</th>
                <th className={th}>Joined</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody className="divide-y divide-bg-border">
              {users.data.rows.map((u) => (
                <tr key={u.id}>
                  <td className={td}>
                    <div className="font-semibold">{u.full_name ?? u.username ?? "No name"}</div>
                    <div className="text-xs text-text-secondary">{u.email}</div>
                  </td>
                  <td className={td}>{u.student_id ?? "-"}</td>
                  <td className={td}>
                    {u.current_level ? `${u.current_level} Level` : u.academic_year ?? "-"}
                    <div className="text-xs text-text-secondary">{u.department}</div>
                  </td>
                  <td className={td}>
                    {u.role === "super_admin" ? (
                      <Pill tone="info">Admin</Pill>
                    ) : isPremium(u) ? (
                      <>
                        <Pill tone="good">Premium</Pill>
                        <div className="text-xs text-text-secondary mt-1">until {date(u.premium_expires_at!)}</div>
                      </>
                    ) : (
                      <Pill>Free</Pill>
                    )}
                  </td>
                  <td className={`${td} whitespace-nowrap`}>{date(u.created_at)}</td>
                  <td className={`${td} text-right`}>
                    <button className={btn} onClick={() => setOpen(u)}>
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Pager page={page} size={SIZE} total={users.data?.total ?? 0} onPage={setPage} />
      {open && (
        <UserPanel
          user={open}
          premium={isPremium(open)}
          onClose={() => setOpen(null)}
          onSaved={() => {
            void qc.invalidateQueries({ queryKey: ["admin-users"] });
            void qc.invalidateQueries({ queryKey: ["admin-stats"] });
            setOpen(null);
          }}
        />
      )}
    </div>
  );
}

function UserPanel({ user, premium, onClose, onSaved }: { user: UserRow; premium: boolean; onClose: () => void; onSaved: () => void }) {
  const [username, setUsername] = useState(user.username ?? "");
  const [days, setDays] = useState("30");
  const [reason, setReason] = useState("");
  const renamed = username.trim() !== (user.username ?? "");
  const close = useUnsavedChanges(renamed || !!reason.trim(), onClose);
  const rename = useMutation({ mutationFn: () => adminUpdateUsername(user.id, username.trim()), onSuccess: onSaved });
  const extend = useMutation({ mutationFn: (n: number) => extendPremium(user.id, n, reason.trim()), onSuccess: onSaved });
  const busy = rename.isPending || extend.isPending;
  const noReason = reason.trim().length < 3;
  const count = Number(days);

  return (
    <Dialog title={user.full_name ?? user.username ?? "Student"} side onClose={close}>
      <div className="space-y-6">
        <dl className="text-sm grid grid-cols-[110px_1fr] gap-y-2">
          {(
            [
              ["Email", user.email],
              ["Phone", user.phone],
              ["Student ID", user.student_id],
              ["Level", user.current_level ? `${user.current_level} Level` : user.academic_year],
              ["Faculty", user.faculty],
              ["Department", user.department],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-text-secondary">{k}</dt>
              <dd className="text-text-primary break-words">{v ?? "-"}</dd>
            </div>
          ))}
        </dl>

        <section className="space-y-2">
          <Labelled label="Username">
            <input className={input} value={username} onChange={(e) => setUsername(e.target.value)} />
          </Labelled>
          <button className={btn} disabled={!renamed || username.trim().length < 3 || busy} onClick={() => rename.mutate()}>
            Save username
          </button>
        </section>

        {user.role === "student" ? (
          <section className="space-y-3">
            <h4 className="text-sm font-bold text-text-primary">
              Premium {premium ? `until ${date(user.premium_expires_at!)}` : "is not active"}
            </h4>
            <Labelled label="Reason (kept in Activity)">
              <input className={input} value={reason} maxLength={200} placeholder="e.g. Paid by transfer" onChange={(e) => setReason(e.target.value)} />
            </Labelled>
            <div className="flex gap-2 items-end">
              <Labelled label="Days to add">
                <input className={`${input} !w-28`} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, "").slice(0, 3))} />
              </Labelled>
              <button className={btnPrimary} disabled={noReason || !(count >= 1 && count <= 730) || busy} onClick={() => extend.mutate(count)}>
                {premium ? "Extend" : "Give premium"}
              </button>
            </div>
            {premium && (
              <button
                className={`${btn} !text-red-600`}
                disabled={noReason || busy}
                onClick={() => confirm("End this student's premium now?") && extend.mutate(0)}
              >
                End premium now
              </button>
            )}
          </section>
        ) : (
          <p className="text-sm text-text-secondary">Admins have full access to every course without premium.</p>
        )}
        <FormError error={rename.error ?? extend.error} />
      </div>
    </Dialog>
  );
}
