import { Skeleton } from "./Skeleton";

export interface LoadingSkeletonProps {
  /** Number of skeleton rows to render. */
  rows?: number;
  /** Show a heading skeleton above the rows. */
  heading?: boolean;
}

/** Generic content loading placeholder. */
export function LoadingSkeleton({ rows = 3, heading = true }: LoadingSkeletonProps) {
  return (
    <div aria-busy="true" aria-label="Loading content" role="status">
      <span className="visually-hidden">Loading…</span>
      {heading ? <Skeleton width="40%" height={28} style={{ marginBottom: 16 }} /> : null}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {Array.from({ length: rows }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton rows never reorder
          <Skeleton key={i} height={72} />
        ))}
      </div>
    </div>
  );
}
