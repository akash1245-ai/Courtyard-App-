import { useEffect } from "react";
import { useBlocker } from "react-router-dom";

/**
 * Guard against losing unsaved form changes.
 * - beforeunload: browser tab close / refresh
 * - useBlocker: in-app navigation (requires a data router)
 *
 * Returns the blocker so the caller can render a ConfirmDialog when
 * blocker.state === "blocked".
 */
export function useUnsavedChanges(dirty: boolean) {
  const blocker = useBlocker(dirty);

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  return blocker;
}
