import clsx from "clsx";
import { Check } from "lucide-react";
import styles from "./Stepper.module.css";

export interface StepItem {
  id: string;
  label: string;
  /** Optional timestamp / actor / detail line. */
  meta?: string;
  state: "done" | "current" | "upcoming";
}

export interface StepperProps {
  steps: StepItem[];
  ariaLabel?: string;
}

/** Vertical progress stepper (e.g. complaint lifecycle). */
export function Stepper({ steps, ariaLabel = "Progress" }: StepperProps) {
  return (
    <ol className={styles.stepper} aria-label={ariaLabel}>
      {steps.map((step, i) => (
        <li
          key={step.id}
          className={clsx(
            styles.step,
            step.state === "done" && styles.done,
            step.state === "current" && styles.current,
          )}
          aria-current={step.state === "current" ? "step" : undefined}
        >
          <span className={styles.marker} aria-hidden="true">
            {step.state === "done" ? <Check size={16} /> : i + 1}
          </span>
          <div className={styles.body}>
            <p className={styles.label}>{step.label}</p>
            {step.meta ? <p className={styles.meta}>{step.meta}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
