import clsx from "clsx";
import type { HTMLAttributes, ReactNode } from "react";
import styles from "./SectionCard.module.css";

export interface SectionCardProps extends HTMLAttributes<HTMLElement> {
  children: ReactNode;
  /** Render as a different landmark element. */
  as?: "section" | "article" | "div";
}

export function SectionCard({
  as: Tag = "section",
  className,
  children,
  ...rest
}: SectionCardProps) {
  return (
    <Tag className={clsx(styles.card, className)} {...rest}>
      {children}
    </Tag>
  );
}
