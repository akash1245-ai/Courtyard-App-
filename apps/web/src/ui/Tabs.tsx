import clsx from "clsx";
import { type KeyboardEvent, type ReactNode, useId, useRef } from "react";
import styles from "./Tabs.module.css";

export interface TabItem {
  id: string;
  label: string;
  count?: number;
  disabled?: boolean;
  content: ReactNode;
}

export interface TabsProps {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  className?: string;
}

/** Accessible tablist with arrow-key navigation (WAI-ARIA tabs pattern). */
export function Tabs({ items, activeId, onChange, ariaLabel, className }: TabsProps) {
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activeIndex = items.findIndex((t) => t.id === activeId);
  const active = items[activeIndex] ?? items[0];

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1;
    if (e.key === "ArrowRight") next = (index + 1) % items.length;
    else if (e.key === "ArrowLeft") next = (index - 1 + items.length) % items.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    if (next >= 0) {
      e.preventDefault();
      const target = items[next];
      if (target && !target.disabled) {
        onChange(target.id);
        tabRefs.current[next]?.focus();
      }
    }
  };

  return (
    <div className={className}>
      <div className={styles.tablist} role="tablist" aria-label={ariaLabel}>
        {items.map((item, i) => (
          <button
            type="button"
            key={item.id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            role="tab"
            id={`${baseId}-tab-${item.id}`}
            aria-selected={item.id === activeId}
            aria-controls={`${baseId}-panel-${item.id}`}
            tabIndex={item.id === activeId ? 0 : -1}
            className={styles.tab}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            {item.label}
            {typeof item.count === "number" ? (
              <span className={styles.count} aria-hidden="true">
                {item.count}
              </span>
            ) : null}
          </button>
        ))}
      </div>
      {active ? (
        <div
          key={active.id}
          role="tabpanel"
          id={`${baseId}-panel-${active.id}`}
          aria-labelledby={`${baseId}-tab-${active.id}`}
          className={clsx(styles.panel)}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: tab panel is intentionally keyboard-focusable
          tabIndex={0}
        >
          {active.content}
        </div>
      ) : null}
    </div>
  );
}
