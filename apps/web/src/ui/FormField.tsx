import clsx from "clsx";
import { type ReactNode, useId } from "react";
import styles from "./FormField.module.css";

export interface FormFieldProps {
  /** Visible label text. */
  label: string;
  /** Associate the label with a control id. If omitted, one is generated
   *  and exposed via the render prop. */
  htmlFor?: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  className?: string;
  children:
    | ReactNode
    | ((props: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode);
}

/**
 * Labelled form field wrapper. Provides label, hint and error text wired
 * through aria-describedby / aria-invalid. Use as a render prop to get the
 * generated id, or pass htmlFor + a plain child.
 */
export function FormField({
  label,
  htmlFor,
  hint,
  error,
  optional,
  className,
  children,
}: FormFieldProps) {
  const generatedId = useId();
  const id = htmlFor ?? generatedId;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  const invalid = Boolean(error);

  return (
    <div className={clsx(styles.field, className)}>
      <div className={styles.labelRow}>
        <label className="label" htmlFor={id}>
          {label}
        </label>
        {optional ? <span className={styles.optional}>Optional</span> : null}
      </div>
      {typeof children === "function" ? children({ id, describedBy, invalid }) : children}
      {hint ? (
        <span id={hintId} className="hint">
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={errorId} className="field-error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
