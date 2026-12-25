import { CheckCircle2, Info, X } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import styles from "./LiveRegion.module.css";

type AnnouncePriority = "polite" | "assertive";

interface AnnounceOptions {
  priority?: AnnouncePriority;
}

interface ToastItem {
  id: number;
  message: string;
  priority: AnnouncePriority;
}

interface AnnouncerContextValue {
  announce: (message: string, options?: AnnounceOptions) => void;
}

const TOAST_DURATION_MS = 4000;

const AnnouncerContext = createContext<AnnouncerContextValue | null>(null);

/**
 * Provides a single persistent aria-live region paired with a subtle visual
 * toast notification. Announce once on user actions — never on polling ticks.
 */
export function AnnouncerProvider({ children }: { children: ReactNode }) {
  const [politeMsg, setPoliteMsg] = useState("");
  const [assertiveMsg, setAssertiveMsg] = useState("");
  const [toast, setToast] = useState<ToastItem | null>(null);
  const counterRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const dismissToast = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const announce = useCallback((message: string, options?: AnnounceOptions) => {
    const priority: AnnouncePriority = options?.priority === "assertive" ? "assertive" : "polite";
    // Append a zero-width counter so repeated identical messages re-announce.
    counterRef.current += 1;
    const suffix = "\u200B".repeat(counterRef.current % 2 === 0 ? 1 : 2);
    const text = message + suffix;

    if (priority === "assertive") {
      setAssertiveMsg("");
      requestAnimationFrame(() => setAssertiveMsg(text));
    } else {
      setPoliteMsg("");
      requestAnimationFrame(() => setPoliteMsg(text));
    }

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    setToast({ id: counterRef.current, message, priority });
    timerRef.current = window.setTimeout(() => {
      setToast(null);
      timerRef.current = null;
    }, TOAST_DURATION_MS);
  }, []);

  const value = useMemo(() => ({ announce }), [announce]);

  return (
    <AnnouncerContext.Provider value={value}>
      {children}
      <div className={styles.region} role="status" aria-live="polite" aria-atomic="true">
        {politeMsg}
      </div>
      <div className={styles.region} role="alert" aria-live="assertive" aria-atomic="true">
        {assertiveMsg}
      </div>
      {toast ? (
        <div
          key={toast.id}
          className={`${styles.toast} ${toast.priority === "assertive" ? styles.toastAssertive : ""}`}
          aria-hidden="true"
        >
          <span className={styles.toastIcon}>
            {toast.priority === "assertive" ? (
              <Info size={18} aria-hidden="true" />
            ) : (
              <CheckCircle2 size={18} aria-hidden="true" />
            )}
          </span>
          <span className={styles.toastMessage}>{toast.message}</span>
          <button
            type="button"
            className={styles.toastClose}
            onClick={dismissToast}
            tabIndex={-1}
            aria-label="Dismiss notification"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </AnnouncerContext.Provider>
  );
}

export function useAnnouncer(): AnnouncerContextValue {
  const ctx = useContext(AnnouncerContext);
  if (!ctx) {
    throw new Error("useAnnouncer must be used within <AnnouncerProvider>");
  }
  return ctx;
}
