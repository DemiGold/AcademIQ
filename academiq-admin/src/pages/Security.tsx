import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import LoadError from "../components/ui/LoadError";
import { FormError, Labelled, PageTitle } from "../components/ui/Kit";
import { btn, btnPrimary, card, date, input } from "../lib/ui";
import { finishEnrolment, listFactors, removeFactor, startEnrolment } from "../services/mfa";

export default function Security() {
  const qc = useQueryClient();
  const factors = useQuery({ queryKey: ["mfa"], queryFn: listFactors });
  const devices = factors.data?.filter((f) => f.status === "verified") ?? [];
  const [name, setName] = useState("My phone");
  const [code, setCode] = useState("");
  const start = useMutation({ mutationFn: () => startEnrolment(name.trim()) });
  const finish = useMutation({
    mutationFn: () => finishEnrolment(start.data!.id, code),
    onSuccess: () => {
      start.reset();
      setCode("");
      return qc.invalidateQueries({ queryKey: ["mfa"] });
    },
  });
  const remove = useMutation({ mutationFn: removeFactor, onSuccess: () => qc.invalidateQueries({ queryKey: ["mfa"] }) });

  const askRemove = (id: string) => {
    const last = devices.length === 1 ? " Without it, a password alone opens the admin panel." : "";
    if (confirm(`Remove this device?${last}`)) remove.mutate(id);
  };

  return (
    <div className="space-y-5 max-w-xl">
      <PageTitle
        title="Security"
        text="Add an authenticator app, such as Google Authenticator. After that, logging in needs its code as well as your password, and the database enforces it."
      />
      <div className={card}>
        {factors.isLoading ? (
          <p className="p-6 text-sm text-text-secondary">Loading…</p>
        ) : !factors.data ? (
          <LoadError what="your devices" onRetry={() => void factors.refetch()} retrying={factors.isFetching} />
        ) : devices.length === 0 ? (
          <p className="p-6 text-sm text-text-primary">No device yet. Your password is the only protection.</p>
        ) : (
          <ul className="divide-y divide-bg-border">
            {devices.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span>
                  <span className="font-semibold text-text-primary">{f.friendly_name || "Authenticator"}</span>
                  <span className="text-text-secondary">, added {date(f.created_at)}</span>
                </span>
                <button className={`${btn} !text-red-600`} disabled={remove.isPending} onClick={() => askRemove(f.id)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {devices.length === 1 && (
        <p className="text-sm text-text-primary">Add a second device too. If you lose your only one, you'll need the Supabase dashboard to get back in.</p>
      )}

      {start.data ? (
        <form
          className={`${card} p-5 space-y-4`}
          onSubmit={(e) => {
            e.preventDefault();
            finish.mutate();
          }}
        >
          <p className="text-sm text-text-primary">Scan this with your authenticator app, then type the 6-digit code it shows.</p>
          <img src={start.data.qr} alt="QR code for your authenticator app" className="w-44 h-44" />
          <p className="text-xs text-text-secondary break-all">Can't scan? Type this key: {start.data.secret}</p>
          <Labelled label="Code">
            <input className={`${input} !w-36 tracking-widest`} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
          </Labelled>
          <FormError error={finish.error} />
          <button className={btnPrimary} disabled={code.length !== 6 || finish.isPending}>
            Turn it on
          </button>
        </form>
      ) : (
        <div className="flex gap-2 items-end">
          <Labelled label="Device name">
            <input className={input} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          </Labelled>
          <button className={btnPrimary} disabled={!name.trim() || start.isPending || !factors.data} onClick={() => start.mutate()}>
            Add device
          </button>
        </div>
      )}
      <FormError error={start.error ?? remove.error} />
    </div>
  );
}
