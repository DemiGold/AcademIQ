import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ChevronRight, Loader2 } from "lucide-react";
import { classNames } from "../../lib/utils";

/** The title at the top of every page. */
export function PageHeader({
  title,
  subtitle,
  back,
  action,
}: {
  title: string;
  subtitle?: ReactNode;
  back?: { to: string; label: string };
  action?: ReactNode;
}) {
  return (
    <header>
      {back && (
        <Link
          to={back.to}
          className="inline-flex items-center gap-1.5 -ml-1 px-1 py-2 text-sm font-medium text-text-secondary hover:text-text-primary transition"
        >
          <ArrowLeft size={16} /> {back.label}
        </Link>
      )}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-text-primary tracking-tight">{title}</h1>
          {subtitle && <div className="text-sm text-text-secondary mt-1">{subtitle}</div>}
        </div>
        {action}
      </div>
    </header>
  );
}

export function Section({ title, link, children }: { title: string; link?: { to: string; label: string }; children: ReactNode }) {
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3 mb-2">
        <h2 className="text-base font-semibold text-text-primary">{title}</h2>
        {link && (
          <Link to={link.to} className="text-sm font-medium text-brand-primary hover:underline py-1">
            {link.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** A bordered group of rows. */
export function List({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-bg-border bg-bg-secondary divide-y divide-bg-border overflow-hidden">
      {children}
    </div>
  );
}

const rowClass =
  "w-full flex items-center gap-3 px-4 py-3 min-h-[60px] text-left hover:bg-bg-tertiary/60 active:bg-bg-tertiary transition";

/** One line in a List. Goes somewhere when `to` or `onClick` is given. */
export function Row({
  to,
  onClick,
  lead,
  title,
  detail,
  end,
}: {
  to?: string;
  onClick?: () => void;
  lead?: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
  end?: ReactNode;
}) {
  const body = (
    <>
      {lead}
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold text-text-primary">{title}</span>
        {detail && <span className="block text-sm text-text-secondary mt-0.5">{detail}</span>}
      </span>
      {end}
      {(to || onClick) && <ChevronRight size={18} className="text-text-muted shrink-0" />}
    </>
  );
  if (to) return <Link to={to} className={rowClass}>{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={rowClass}>{body}</button>;
  return <div className="flex items-center gap-3 px-4 py-3 min-h-[60px]">{body}</div>;
}

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 p-1 rounded-xl bg-bg-tertiary">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={classNames(
            "flex-1 px-2 min-h-[40px] rounded-lg text-sm font-semibold transition",
            value === o.value
              ? "bg-bg-secondary text-text-primary shadow-sm"
              : "text-text-secondary hover:text-text-primary"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-bg-border px-6 py-10 text-center">
      <h3 className="text-base font-semibold text-text-primary">{title}</h3>
      {text && <p className="text-sm text-text-secondary mt-1 max-w-sm mx-auto">{text}</p>}
      {children && <div className="mt-5 flex justify-center">{children}</div>}
    </div>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center py-16" role="status">
      <Loader2 size={24} className="animate-spin text-text-muted" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function ProgressBar({ value, total, label }: { value: number; total: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={total}
      className="h-1.5 rounded-full bg-bg-tertiary overflow-hidden"
    >
      <div className="h-full rounded-full bg-brand-primary" style={{ width: `${total ? (value / total) * 100 : 0}%` }} />
    </div>
  );
}

export const inputClass =
  "w-full rounded-lg border border-bg-border bg-bg-secondary text-text-primary placeholder:text-text-muted text-base px-3 py-2.5 min-h-[44px] focus:outline-none focus:ring-2 focus:border-brand-primary focus:ring-brand-primary/20 transition";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-semibold text-text-primary mb-1.5">
        {label}
        {hint && <span className="font-normal text-text-muted"> ({hint})</span>}
      </span>
      {children}
    </label>
  );
}
