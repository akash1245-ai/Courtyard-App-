import clsx from "clsx";
import type { CSSProperties } from "react";
import styles from "./Skeleton.module.css";

export interface SkeletonProps {
  width?: string | number;
  height?: string | number;
  className?: string;
  style?: CSSProperties;
  /** Shape variant. */
  variant?: "text" | "circle" | "rect";
}

export function Skeleton({ width, height, variant = "rect", className, style }: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={clsx(styles.skeleton, className)}
      style={{
        width: typeof width === "number" ? `${width}px` : width,
        height: typeof height === "number" ? `${height}px` : height,
        borderRadius: variant === "circle" ? "50%" : variant === "text" ? "6px" : undefined,
        ...style,
      }}
    />
  );
}
