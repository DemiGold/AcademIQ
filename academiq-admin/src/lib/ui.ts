/** Shared styles and wording for admin pages. */
export const input =
  "w-full px-3 py-2 min-h-[40px] rounded-lg border border-bg-border bg-white text-sm text-text-primary focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/10 transition disabled:opacity-60";
export const btn =
  "inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-bg-border bg-white text-sm font-semibold text-text-secondary hover:bg-bg-tertiary transition disabled:opacity-50 disabled:cursor-not-allowed";
export const btnPrimary =
  "inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-brand-primary text-sm font-semibold text-white hover:opacity-90 transition disabled:opacity-50 disabled:cursor-not-allowed";
export const card = "bg-white rounded-xl border border-bg-border";
export const th = "px-4 py-3 text-left text-xs font-semibold text-text-secondary";
export const td = "px-4 py-3 text-sm text-text-primary align-top";

export const semesterName = (n: number) => (n === 1 ? "First" : "Second");
export const sessionName = (start: number) => `${start}/${start + 1}`;
export const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export const statusTone = (status: string) =>
  ({ pending: "wait", under_review: "info", approved: "info", resolved: "good", added: "good", rejected: "bad" })[status] ?? "plain";
