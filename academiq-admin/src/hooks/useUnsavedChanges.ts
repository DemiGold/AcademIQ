import { useEffect } from "react";

/**
 * Protects typed work in a dialog. Returns a function that closes it, asking
 * first when there are changes. Also warns before the browser tab is closed.
 */
export function useUnsavedChanges(changed: boolean, close: () => void): () => void {
  useEffect(() => {
    if (!changed) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed]);

  return () => {
    if (!changed || confirm("Discard your unsaved changes?")) close();
  };
}
