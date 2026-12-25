import { ChevronDown, RotateCcw } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "./Button";
import styles from "./FilterBar.module.css";

export interface FilterBarProps {
  children: ReactNode;
  /** Called when the user clicks Reset. */
  onReset: () => void;
  /** Whether any filter is currently active (enables Reset). */
  hasActiveFilters?: boolean;
  /** Label for the mobile expand/collapse toggle. */
  toggleLabel?: string;
}

/**
 * Persistent filter row on >=640px; collapsible stacked panel on mobile.
 * Filter state itself lives in the URL (handled by feature pages).
 */
export function FilterBar({
  children,
  onReset,
  hasActiveFilters = true,
  toggleLabel = "Filters",
}: FilterBarProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className={styles.bar} data-open={open}>
      <button
        type="button"
        className={styles.toggle}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        {toggleLabel}
        <ChevronDown
          size={18}
          aria-hidden="true"
          style={{ transform: open ? "rotate(180deg)" : undefined, transition: "transform 120ms" }}
        />
      </button>
      <div className={styles.fields}>{children}</div>
      <div className={styles.actions}>
        <Button variant="ghost" onClick={onReset} disabled={!hasActiveFilters} type="button">
          <RotateCcw size={16} aria-hidden="true" />
          Reset
        </Button>
      </div>
    </div>
  );
}
