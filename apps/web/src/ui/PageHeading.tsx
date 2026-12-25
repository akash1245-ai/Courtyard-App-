import clsx from "clsx";
import { type ReactNode, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import styles from "./PageHeading.module.css";

export interface PageHeadingProps {
  title: string;
  eyebrow?: string;
  description?: string;
  actions?: ReactNode;
  /** Render the title in Georgia display type (welcome/hero headings only). */
  hero?: boolean;
  /** Focus the h1 on mount / route change (default true). */
  autoFocus?: boolean;
}

/**
 * Page-level h1 with optional eyebrow, description and actions.
 * Moves focus to the heading on route change (not initial load)
 * so screen-reader users land on the new page title.
 */
export function PageHeading({
  title,
  eyebrow,
  description,
  actions,
  hero = false,
  autoFocus = true,
}: PageHeadingProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const location = useLocation();
  const isFirstRender = useRef(true);

  // biome-ignore lint/correctness/useExhaustiveDependencies: pathname intentionally triggers focus after navigation
  useEffect(() => {
    if (!autoFocus) return;
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [location.pathname, autoFocus]);

  return (
    <div className={clsx(styles.heading, hero && styles.hero)}>
      <div className={styles.row}>
        <div>
          {eyebrow ? <span className={styles.eyebrow}>{eyebrow}</span> : null}
          <h1 className={styles.title} ref={headingRef} tabIndex={-1}>
            {title}
          </h1>
          {description ? <p className={styles.description}>{description}</p> : null}
        </div>
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </div>
    </div>
  );
}
