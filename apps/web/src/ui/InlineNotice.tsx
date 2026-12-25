import clsx from "clsx";
import { AlertTriangle, CheckCircle, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import styles from "./InlineNotice.module.css";

export type NoticeTone = "info" | "success" | "warning" | "danger";

const ICONS: Record<NoticeTone, typeof Info> = {
  info: Info,
  success: CheckCircle,
  warning: AlertTriangle,
  danger: XCircle,
};

export interface InlineNoticeProps {
  tone?: NoticeTone;
  title?: string;
  children: ReactNode;
  className?: string;
}

export function InlineNotice({ tone = "info", title, children, className }: InlineNoticeProps) {
  const Icon = ICONS[tone];
  return (
    <div
      className={clsx(styles.notice, styles[tone], className)}
      role={tone === "danger" ? "alert" : "status"}
    >
      <Icon className={styles.icon} size={18} aria-hidden="true" />
      <div className={styles.content}>
        {title ? <p className={styles.title}>{title}</p> : null}
        {children}
      </div>
    </div>
  );
}
