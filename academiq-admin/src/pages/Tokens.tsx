import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Download, Plus, Trash2 } from "lucide-react";
import LoadError from "../components/ui/LoadError";
import { Dialog, FormError, Labelled, Pager, PageTitle, Pill } from "../components/ui/Kit";
import { btn, btnPrimary, card, date, input, td, th } from "../lib/ui";
import { downloadCsv, fetchAllRows } from "../lib/csv";
import { deleteToken, fetchTokens, generateTokens, type TokenRow } from "../services/adminService";

const SIZE = 50;
type Status = "all" | "used" | "unused";

export default function Tokens() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<Status>("all");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const tokens = useQuery({
    queryKey: ["tokens", status, page],
    queryFn: () => fetchTokens(status, SIZE, (page - 1) * SIZE),
    placeholderData: (previous) => previous,
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["tokens"] });
    void qc.invalidateQueries({ queryKey: ["admin-stats"] });
  };
  const remove = useMutation({ mutationFn: (t: TokenRow) => deleteToken(t.id), onSuccess: refresh });
  const exporting = useMutation({
    mutationFn: async () => {
      const rows = await fetchAllRows((limit, offset) => fetchTokens(status, limit, offset), 500);
      downloadCsv(
        "tokens",
        rows.map((t) => ({ code: t.token_code, status: t.is_used ? "used" : "unused", used_by: t.used_by_email, used_at: t.used_at, price_naira: t.price_naira, created_at: t.created_at }))
      );
    },
  });

  return (
    <div className="space-y-5">
      <PageTitle title="Tokens" text="Each one gives 30 days of premium, once.">
        <button className={btn} disabled={!tokens.data?.total || exporting.isPending} onClick={() => exporting.mutate()}>
          <Download size={16} /> {exporting.isPending ? "Exporting…" : "Export all"}
        </button>
        <button className={btnPrimary} onClick={() => setCreating(true)}>
          <Plus size={16} /> Create tokens
        </button>
      </PageTitle>
      <select
        className={`${input} !w-auto`}
        aria-label="Status"
        value={status}
        onChange={(e) => {
          setStatus(e.target.value as Status);
          setPage(1);
        }}
      >
        <option value="all">All tokens</option>
        <option value="unused">Unused</option>
        <option value="used">Used</option>
      </select>
      <FormError error={remove.error ?? exporting.error} />
      <div className={`${card} overflow-x-auto`}>
        {tokens.isError && !tokens.data ? (
          <LoadError what="the tokens" onRetry={() => void tokens.refetch()} retrying={tokens.isFetching} />
        ) : !tokens.data ? (
          <p className="p-10 text-center text-sm text-text-secondary">Loading…</p>
        ) : tokens.data.rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-text-secondary">No tokens here.</p>
        ) : (
          <table className="w-full min-w-[640px]">
            <thead className="border-b border-bg-border">
              <tr>
                <th className={th}>Code</th>
                <th className={th}>Status</th>
                <th className={th}>Price</th>
                <th className={th}>Created</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody className="divide-y divide-bg-border">
              {tokens.data.rows.map((t) => (
                <tr key={t.id}>
                  <td className={`${td} font-mono font-semibold`}>{t.token_code}</td>
                  <td className={td}>
                    {t.is_used ? <Pill>Used</Pill> : <Pill tone="good">Unused</Pill>}
                    {t.is_used && (
                      <div className="text-xs text-text-secondary mt-1">
                        {t.used_by_email ?? "Deleted account"}
                        {t.used_at && `, ${date(t.used_at)}`}
                      </div>
                    )}
                  </td>
                  <td className={td}>₦{t.price_naira.toLocaleString()}</td>
                  <td className={`${td} whitespace-nowrap`}>{date(t.created_at)}</td>
                  <td className={`${td} text-right whitespace-nowrap`}>
                    {!t.is_used && (
                      <>
                        <CopyButton text={t.token_code} label={`Copy ${t.token_code}`} />
                        <button
                          className="p-2 rounded-lg hover:bg-red-50 text-red-600"
                          aria-label={`Delete ${t.token_code}`}
                          disabled={remove.isPending}
                          onClick={() => confirm(`Delete ${t.token_code}? Nobody will be able to use it.`) && remove.mutate(t)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Pager page={page} size={SIZE} total={tokens.data?.total ?? 0} onPage={setPage} />
      {creating && <CreateTokens onClose={() => setCreating(false)} onCreated={refresh} />}
    </div>
  );
}

function CopyButton({ text, label, children }: { text: string; label: string; children?: React.ReactNode }) {
  const [state, setState] = useState<"" | "Copied" | "Couldn't copy">("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("Copied");
    } catch {
      setState("Couldn't copy");
    }
    setTimeout(() => setState(""), 1500);
  };
  return (
    <button className={children ? btn : "p-2 rounded-lg hover:bg-bg-tertiary text-text-secondary"} aria-label={label} onClick={copy}>
      {state || (
        <>
          <Copy size={16} /> {children}
        </>
      )}
    </button>
  );
}

function CreateTokens({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [count, setCount] = useState("10");
  const [price, setPrice] = useState("2000");
  const create = useMutation({ mutationFn: () => generateTokens(Number(count), Number(price)), onSuccess: onCreated });
  const valid = Number(count) >= 1 && Number(count) <= 100 && price !== "";
  if (create.data) {
    return (
      <Dialog title={`${create.data.length} tokens created`} onClose={onClose}>
        <pre className="p-4 rounded-lg bg-bg-primary text-sm font-mono max-h-72 overflow-y-auto">{create.data.join("\n")}</pre>
        <div className="flex gap-2 mt-4">
          <CopyButton text={create.data.join("\n")} label="Copy all codes">
            Copy all
          </CopyButton>
          <button className={btn} onClick={() => downloadCsv("new-tokens", create.data.map((code) => ({ code, price_naira: Number(price) })))}>
            <Download size={16} /> Download
          </button>
          <button className={btnPrimary} onClick={onClose}>
            Done
          </button>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog title="Create tokens" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) create.mutate();
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <Labelled label="How many (up to 100)">
            <input className={input} inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, "").slice(0, 3))} />
          </Labelled>
          <Labelled label="Price in naira">
            <input className={input} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, "").slice(0, 7))} />
          </Labelled>
        </div>
        <FormError error={create.error} />
        <button className={btnPrimary} disabled={!valid || create.isPending}>
          {create.isPending ? "Creating…" : "Create"}
        </button>
      </form>
    </Dialog>
  );
}
