import clsx from "clsx";
import type { ReactNode } from "react";
import styles from "./StatusBadge.module.css";

export type StatusTone = "neutral" | "pending" | "success" | "danger" | "info";

export interface StatusBadgeProps {
  tone?: StatusTone;
  /** Visible text — never rely on colour alone. */
  children: ReactNode;
  /** Optional leading icon (decorative). */
  icon?: ReactNode;
  className?: string;
}

export function StatusBadge({ tone = "neutral", icon, children, className }: StatusBadgeProps) {
  return (
    <span className={clsx(styles.badge, styles[tone], className)}>
      {icon ? (
        <span aria-hidden="true" style={{ display: "inline-flex" }}>
          {icon}
        </span>
      ) : null}
      {children}
    </span>
  );
}
