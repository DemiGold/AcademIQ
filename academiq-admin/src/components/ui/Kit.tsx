import { useEffect, useId, useRef, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { btn } from "../../lib/ui";

export function PageTitle({ title, text, children }: { title: string; text?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 flex-wrap">
      <div>
        <h2 className="text-xl font-bold text-text-primary">{title}</h2>
        {text && <p className="text-sm text-text-secondary mt-1">{text}</p>}
      </div>
      {children && <div className="flex gap-2 flex-wrap">{children}</div>}
    </div>
  );
}

export function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-text-secondary mb-1.5">{label}</span>
      {children}
    </label>
  );
}

const PILLS: Record<string, string> = {
  good: "bg-green-50 text-green-700",
  wait: "bg-amber-50 text-amber-700",
  info: "bg-blue-50 text-blue-700",
  bad: "bg-red-50 text-red-700",
  plain: "bg-bg-tertiary text-text-secondary",
};
export function Pill({ tone = "plain", children }: { tone?: string; children: ReactNode }) {
  return <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${PILLS[tone] ?? PILLS.plain}`}>{children}</span>;
}
export function Pager({ page, size, total, onPage }: { page: number; size: number; total: number; onPage: (page: number) => void }) {
  if (total === 0) return null;
  const last = Math.ceil(total / size);
  return (
    <div className="flex items-center justify-between text-sm text-text-secondary">
      <span>
        {(page - 1) * size + 1} to {Math.min(page * size, total)} of {total}
      </span>
      {last > 1 && (
        <div className="flex gap-2">
          <button className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)}>
            <ChevronLeft size={16} /> Back
          </button>
          <button className={btn} disabled={page >= last} onClick={() => onPage(page + 1)}>
            Next <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

/** A dialog, or a full-height panel on the right. Render only while open. */
export function Dialog({
  title,
  onClose,
  side = false,
  wide = false,
  children,
}: {
  title: string;
  onClose: () => void;
  side?: boolean;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus();
    };
  }, []);
  return (
    <div className={`fixed inset-0 !m-0 z-50 bg-black/40 flex ${side ? "justify-end" : "items-center justify-center p-4"}`} onClick={onClose}>
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        onClick={(e) => e.stopPropagation()}
        className={`bg-white shadow-2xl w-full flex flex-col outline-none ${wide ? "max-w-2xl" : "max-w-lg"} ${side ? "h-full" : "rounded-2xl max-h-[92vh]"}`}
      >
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-bg-border shrink-0">
          <h3 id={id} className="text-base font-bold text-text-primary">
            {title}
          </h3>
          <button type="button" onClick={onClose} aria-label="Close" className="p-2 -mr-2 rounded-lg hover:bg-bg-tertiary text-text-secondary">
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}

export function FormError({ error }: { error: Error | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
      {error.message}
    </p>
  );
}
