import clsx from "clsx";
import styles from "./Timeline.module.css";

export type TimelineKind = "info" | "success" | "warning" | "danger" | "neutral";

export interface TimelineItem {
  id: string;
  /** Short uppercase kind label, e.g. "STATUS", "COMMENT". */
  kind?: string;
  /** Tone of the timeline dot. */
  tone?: TimelineKind;
  actorName: string;
  /** ISO timestamp — formatted by the caller or via formatDateTime. */
  timestamp: string;
  body: string;
}

export interface TimelineProps {
  items: TimelineItem[];
  ariaLabel?: string;
  /** Format a raw ISO timestamp for display. */
  formatTime?: (iso: string) => string;
}

/** Chronological ordered list of updates (oldest first). */
export function Timeline({ items, ariaLabel = "Timeline", formatTime }: TimelineProps) {
  return (
    <ol className={styles.timeline} aria-label={ariaLabel}>
      {items.map((item) => (
        <li key={item.id} className={styles.item}>
          <span
            className={clsx(
              styles.dot,
              item.tone && item.tone !== "neutral" ? styles[item.tone] : undefined,
            )}
            aria-hidden="true"
          />
          <div className={styles.body}>
            <div className={styles.header}>
              <span className={styles.actor}>{item.actorName}</span>
              <time className={styles.time} dateTime={item.timestamp}>
                {formatTime ? formatTime(item.timestamp) : item.timestamp}
              </time>
            </div>
            {item.kind ? <span className={styles.kind}>{item.kind}</span> : null}
            <p className={styles.text}>{item.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
