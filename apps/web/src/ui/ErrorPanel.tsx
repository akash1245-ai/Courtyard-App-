import { AlertCircle } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./Button";
import styles from "./ErrorPanel.module.css";

export interface ErrorPanelProps {
  /** Human-readable error message. */
  message: string;
  /** Server request id for support reference. */
  requestId?: string;
  /** Optional retry handler. */
  onRetry?: () => void;
  /** Retry button label. */
  retryLabel?: string;
  /** Extra actions rendered beside retry. */
  actions?: ReactNode;
  title?: string;
}

export function ErrorPanel({
  message,
  requestId,
  onRetry,
  retryLabel = "Try again",
  actions,
  title = "Something went wrong",
}: ErrorPanelProps) {
  return (
    <div className={styles.panel} role="alert">
      <div className={styles.row}>
        <AlertCircle className={styles.icon} size={20} aria-hidden="true" />
        <div>
          <p className={styles.message}>{title}</p>
          <p className={styles.meta}>{message}</p>
          {requestId ? (
            <p className={styles.meta}>
              Reference: <span className={styles.requestId}>{requestId}</span>
            </p>
          ) : null}
        </div>
      </div>
      {onRetry || actions ? (
        <div className={styles.actions}>
          {onRetry ? (
            <Button variant="danger" onClick={onRetry}>
              {retryLabel}
            </Button>
          ) : null}
          {actions}
        </div>
      ) : null}
    </div>
  );
}
