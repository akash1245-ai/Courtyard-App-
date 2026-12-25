import { forwardRef, type Ref } from "react";
import styles from "./ErrorSummary.module.css";

export interface ErrorSummaryItem {
  /** Field name / id to focus when clicked. */
  field: string;
  message: string;
}

export interface ErrorSummaryProps {
  errors: ErrorSummaryItem[];
  title?: string;
}

/**
 * Focusable summary of form errors rendered at the top of a form.
 * Clicking an item moves focus to the offending field.
 * Focus this container (via ref) after a failed submit.
 */
export const ErrorSummary = forwardRef<HTMLDivElement, ErrorSummaryProps>(function ErrorSummary(
  { errors, title = "There is a problem" },
  ref: Ref<HTMLDivElement>,
) {
  if (errors.length === 0) return null;

  const focusField = (field: string) => {
    const el =
      document.getElementById(field) ??
      document.querySelector<HTMLElement>("[name='" + field + "']");
    el?.focus();
  };

  return (
    <div
      className={styles.summary}
      ref={ref}
      tabIndex={-1}
      role="alert"
      aria-labelledby="error-summary-title"
    >
      <p className={styles.title} id="error-summary-title">
        {title}
      </p>
      <ul className={styles.list}>
        {errors.map((e) => (
          <li key={e.field}>
            <button type="button" className={styles.link} onClick={() => focusField(e.field)}>
              {e.message}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
});
