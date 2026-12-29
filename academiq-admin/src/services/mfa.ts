import { supabase } from "./supabase";

/** True when this admin has a second factor and hasn't used it in this login. */
export async function needsCode(): Promise<boolean> {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) throw new Error(error.message);
  return data.nextLevel === "aal2" && data.currentLevel !== "aal2";
}

export async function listFactors() {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw new Error(error.message);
  return data.all.filter((f) => f.factor_type === "totp");
}

/** Accepts a code from any of the admin's devices. */
export async function verifyCode(code: string): Promise<void> {
  const factors = (await listFactors()).filter((f) => f.status === "verified");
  let message = "That code isn't right. Try the next one.";
  for (const factor of factors) {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    if (!error) return;
    if (!/invalid|code/i.test(error.message)) message = error.message;
  }
  throw new Error(message);
}

export async function startEnrolment(name: string) {
  // A half-finished set-up would block a new one.
  for (const f of await listFactors()) {
    if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: name, issuer: "AcademIQ Admin" });
  if (error) throw new Error(error.message);
  return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

export async function finishEnrolment(factorId: string, code: string) {
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) throw new Error(error.message);
}

export async function removeFactor(factorId: string) {
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) throw new Error(error.message);
  await supabase.auth.refreshSession();
}
