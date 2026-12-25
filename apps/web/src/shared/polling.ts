import { useEffect, useRef, useState } from "react";

/** Gate / live panels refetch every 5s. */
export const POLL_GATE_MS = 5000;
/** Feeds and detail panels refetch every 30s. */
export const POLL_FEED_MS = 30000;

/**
 * Deterministic per-component jitter in [0, base * 0.2].
 * Uses a module-level counter so each hook instance gets a stable offset.
 */
let jitterCounter = 0;
function nextJitter(base: number): number {
  jitterCounter += 1;
  // Pseudo-random but deterministic per instance: golden-ratio hash.
  const fraction = (jitterCounter * 0.61803398875) % 1;
  return Math.round(base * 0.2 * fraction);
}

/**
 * TanStack Query refetchInterval callback.
 * Returns false when the tab is hidden; otherwise base + jitter.
 */
export function jitteredInterval(base: number) {
  const jitter = nextJitter(base);
  return (_query: unknown): number | false => {
    if (typeof document !== "undefined" && document.hidden) return false;
    return base + jitter;
  };
}

/**
 * Hook returning a jittered polling interval that pauses when the tab is
 * hidden. Use as refetchInterval for TanStack Query.
 */
export function useLiveInterval(baseMs: number): number | false {
  const jitterRef = useRef<number | null>(null);
  if (jitterRef.current === null) {
    jitterRef.current = nextJitter(baseMs);
  }
  const [hidden, setHidden] = useState(typeof document !== "undefined" ? document.hidden : false);

  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  if (hidden) return false;
  return baseMs + (jitterRef.current ?? 0);
}
