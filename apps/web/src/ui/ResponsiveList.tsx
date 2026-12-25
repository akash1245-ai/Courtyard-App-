import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { EmptyState } from "./EmptyState";
import { LoadingSkeleton } from "./LoadingSkeleton";
import styles from "./ResponsiveList.module.css";

export interface Column<T> {
  /** Column header text (table) / field label (card). */
  header: string;
  /** Render the cell value. */
  cell: (row: T) => ReactNode;
  /** Optional: hide this column on mobile cards. */
  hideOnMobile?: boolean;
  /** Optional: primary line shown at top of mobile card. */
  primary?: boolean;
}

export interface ResponsiveListProps<T> {
  items: T[];
  columns: Array<Column<T>>;
  /** Stable key extractor. */
  keyOf: (row: T) => string;
  /** Called when a row / card is activated. */
  onRowClick?: (row: T) => void;
  /** Row href for link-style navigation (renders <a>). */
  rowHref?: (row: T) => string;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  emptyIcon?: ReactNode;
  ariaLabel?: string;
}

/**
 * Renders a <table> on >=768px and labelled cards below 768px.
 * Includes loading skeleton and empty state.
 */
export function ResponsiveList<T>({
  items,
  columns,
  keyOf,
  onRowClick,
  rowHref,
  loading = false,
  emptyTitle = "Nothing here yet",
  emptyDescription,
  emptyAction,
  emptyIcon,
  ariaLabel,
}: ResponsiveListProps<T>) {
  if (loading) {
    return <LoadingSkeleton rows={4} heading={false} />;
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={emptyIcon}
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }

  const visibleColumns = columns;
  const primaryCol = columns.find((c) => c.primary);
  const cardColumns = columns.filter((c) => !c.hideOnMobile && !c.primary);

  return (
    <div className={styles.wrapper}>
      {/* Table (>=768px) */}
      <div className={styles.tableWrap}>
        <table className={styles.table} aria-label={ariaLabel}>
          <thead>
            <tr>
              {visibleColumns.map((col) => (
                <th key={col.header} scope="col">
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((row) => {
              const key = keyOf(row);
              const clickable = Boolean(onRowClick || rowHref);
              return (
                <tr
                  key={key}
                  data-clickable={clickable}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {visibleColumns.map((col) => (
                    <td key={col.header}>
                      {rowHref && col.primary ? (
                        <Link to={rowHref(row)} onClick={(e) => e.stopPropagation()}>
                          {col.cell(row)}
                        </Link>
                      ) : (
                        col.cell(row)
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Cards (<768px) */}
      <ul className={styles.cards} aria-label={ariaLabel}>
        {items.map((row) => {
          const key = keyOf(row);
          const content = (
            <>
              {primaryCol ? <p className={styles.cardPrimary}>{primaryCol.cell(row)}</p> : null}
              {cardColumns.map((col) => (
                <div key={col.header} className={styles.cardRow}>
                  <span className={styles.cardLabel}>{col.header}</span>
                  <span className={styles.cardValue}>{col.cell(row)}</span>
                </div>
              ))}
            </>
          );
          return (
            <li key={key}>
              {rowHref ? (
                <Link to={rowHref(row)} className={styles.card} style={{ textDecoration: "none" }}>
                  {content}
                </Link>
              ) : (
                <button
                  type="button"
                  className={styles.card}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  disabled={!onRowClick}
                  style={{ cursor: onRowClick ? "pointer" : "default" }}
                >
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
