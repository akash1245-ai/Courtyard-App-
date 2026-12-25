import clsx from "clsx";
import { useState } from "react";
import styles from "./Avatar.module.css";

/**
 * 100 verified CC0-1.0 realistic portrait assets served from the
 * faker-js/assets-person-portrait GitHub repository via jsDelivr.
 * (female/128/0.jpg..49.jpg and male/128/0.jpg..49.jpg — all HTTP 200 verified)
 */
const PORTRAIT_BASE = "https://cdn.jsdelivr.net/gh/faker-js/assets-person-portrait";

const PORTRAITS: readonly string[] = [
  ...Array.from({ length: 50 }, (_, i) => `${PORTRAIT_BASE}/female/128/${i}.jpg`),
  ...Array.from({ length: 50 }, (_, i) => `${PORTRAIT_BASE}/male/128/${i}.jpg`),
];

const NAMED_PORTRAITS: Record<string, string> = {
  "mira@example.test": `${PORTRAIT_BASE}/female/128/1.jpg`,
  "mira shah": `${PORTRAIT_BASE}/female/128/1.jpg`,
  "admin@example.test": `${PORTRAIT_BASE}/male/128/12.jpg`,
  "society admin": `${PORTRAIT_BASE}/male/128/12.jpg`,
  "gate@example.test": `${PORTRAIT_BASE}/male/128/24.jpg`,
  "gate desk": `${PORTRAIT_BASE}/male/128/24.jpg`,
};

// Track assigned portraits across distinct people so lists never repeat faces.
const usedUrls = new Set<string>(Object.values(NAMED_PORTRAITS));
const assignedByKey = new Map<string, string>(Object.entries(NAMED_PORTRAITS));

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function resolvePortraitUrl(name: string, seed?: string, explicitSrc?: string): string {
  if (explicitSrc) return explicitSrc;

  const key = (seed ?? name).trim().toLowerCase() || "courtyard";
  const nameKey = name.trim().toLowerCase();

  const cached = assignedByKey.get(key) ?? assignedByKey.get(nameKey);
  if (cached) {
    assignedByKey.set(key, cached);
    return cached;
  }

  const startIndex = hashSeed(key) % PORTRAITS.length;
  for (let offset = 0; offset < PORTRAITS.length; offset += 1) {
    const candidate = PORTRAITS[(startIndex + offset) % PORTRAITS.length] ?? PORTRAITS[0]!;
    if (!usedUrls.has(candidate)) {
      usedUrls.add(candidate);
      assignedByKey.set(key, candidate);
      if (nameKey) assignedByKey.set(nameKey, candidate);
      return candidate;
    }
  }

  // Only reached if >100 distinct people are rendered in a single session.
  const fallback = PORTRAITS[startIndex] ?? PORTRAITS[0]!;
  assignedByKey.set(key, fallback);
  return fallback;
}

export type AvatarSize = "sm" | "md" | "lg";
export type AvatarShape = "circle" | "rounded";
export type AvatarTone = "primary" | "pending" | "info" | "neutral";

export interface AvatarProps {
  name: string;
  /** Optional stable seed (e.g. email or person name/ID) for consistent portrait selection. */
  seed?: string;
  /** Optional explicit photo URL. */
  src?: string;
  size?: AvatarSize;
  shape?: AvatarShape;
  tone?: AvatarTone;
  className?: string;
  /** Decorative by default when rendered beside the person's name. */
  decorative?: boolean;
}

const SIZE_PX: Record<AvatarSize, number> = {
  sm: 36,
  md: 42,
  lg: 52,
};

/**
 * Displays a unique, realistic profile photo from a 100-portrait CC0 pool
 * with automatic collision avoidance and fallback to crisp initials.
 */
export function Avatar({
  name,
  seed,
  src,
  size = "sm",
  shape = "circle",
  tone = "primary",
  className,
  decorative = true,
}: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const photoUrl = resolvePortraitUrl(name, seed, src);
  const px = SIZE_PX[size];

  return (
    <span
      className={clsx(
        styles.avatar,
        styles[size],
        styles[shape],
        styles[`tone_${tone}`],
        className,
      )}
      aria-hidden={decorative ? "true" : undefined}
    >
      {!failed ? (
        <img
          src={photoUrl}
          alt={decorative ? "" : name}
          width={px}
          height={px}
          loading="lazy"
          decoding="async"
          className={styles.img}
          onError={() => setFailed(true)}
        />
      ) : (
        <span className={styles.initials}>{getInitials(name)}</span>
      )}
    </span>
  );
}
