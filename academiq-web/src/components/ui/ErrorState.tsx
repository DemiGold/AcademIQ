import { WifiOff, RotateCcw } from "lucide-react";
import Button from "./Button";

interface Props {
  /** What could not be loaded, e.g. "your courses". */
  what: string;
  onRetry: () => void;
  retrying?: boolean;
}

/** Shown when something failed to load, so it never looks like "nothing here". */
export default function ErrorState({ what, onRetry, retrying = false }: Props) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-bg-border bg-bg-secondary px-6 py-10 text-center"
    >
      <WifiOff size={24} className="text-text-muted mx-auto mb-3" />
      <h3 className="text-base font-semibold text-text-primary">We couldn't load {what}</h3>
      <p className="text-sm text-text-secondary mt-1 mb-5">
        Check your internet connection and try again.
      </p>
      <Button variant="secondary" onClick={onRetry} loading={retrying}>
        {!retrying && <RotateCcw size={16} />}
        Try again
      </Button>
    </div>
  );
}
