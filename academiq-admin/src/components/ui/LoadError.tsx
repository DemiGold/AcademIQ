import { WifiOff } from "lucide-react";

interface Props {
  /** What could not be loaded, e.g. "the questions". */
  what: string;
  onRetry: () => void;
  retrying?: boolean;
}

/** Shown when a request failed, so it never looks like an empty list. */
export default function LoadError({ what, onRetry, retrying = false }: Props) {
  return (
    <div role="alert" className="p-10 text-center">
      <WifiOff size={24} className="text-text-muted mx-auto mb-3" />
      <p className="text-sm font-semibold text-text-primary">Couldn't load {what}</p>
      <p className="text-xs text-text-secondary mt-1 mb-4">
        This is a loading problem, not an empty list. Check your connection.
      </p>
      <button
        type="button"
        onClick={onRetry}
        disabled={retrying}
        className="px-4 py-2 rounded-lg border border-bg-border text-text-secondary text-sm font-semibold hover:bg-bg-tertiary transition disabled:opacity-50"
      >
        {retrying ? "Trying…" : "Try again"}
      </button>
    </div>
  );
}
