import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { FormError } from "../../components/ui/Kit";
import { btnPrimary, input } from "../../lib/ui";
import { verifyCode } from "../../services/mfa";

/** Asks for the second factor before anything else is shown. */
export default function CodePage({ onDone, onLogout }: { onDone: () => void; onLogout: () => void }) {
  const [code, setCode] = useState("");
  const verify = useMutation({ mutationFn: () => verifyCode(code), onSuccess: onDone, onError: () => setCode("") });
  return (
    <div className="min-h-screen flex items-center justify-center bg-bg-primary p-4">
      <form
        className="w-full max-w-sm bg-white rounded-2xl border border-bg-border p-6 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          verify.mutate();
        }}
      >
        <h1 className="text-lg font-bold text-text-primary">Enter your code</h1>
        <label className="block text-sm text-text-secondary">
          The 6 digits in your authenticator app
          <input
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            className={`${input} mt-2 !text-xl tracking-[0.4em] text-center`}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          />
        </label>
        <FormError error={verify.error} />
        <button className={`${btnPrimary} w-full`} disabled={code.length !== 6 || verify.isPending}>
          {verify.isPending ? "Checking…" : "Continue"}
        </button>
        <button type="button" onClick={onLogout} className="w-full text-sm font-medium text-text-secondary hover:text-text-primary py-1">
          Log out
        </button>
      </form>
    </div>
  );
}
