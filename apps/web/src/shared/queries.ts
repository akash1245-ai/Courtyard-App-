/**
 * Central query key factory. Feature modules extend these with their own
 * detail/filter keys but must root them here to avoid key drift.
 */
export const queryKeys = {
  me: ["me"] as const,
  society: ["society"] as const,
  blocks: ["blocks"] as const,
  flats: ["flats"] as const,
  staff: ["staff"] as const,
  residents: ["residents"] as const,
  visits: {
    all: ["visits"] as const,
    list: (filters: Record<string, unknown>) => ["visits", "list", filters] as const,
    detail: (id: string) => ["visits", "detail", id] as const,
    gate: (filters: Record<string, unknown>) => ["visits", "gate", filters] as const,
  },
  complaints: {
    all: ["complaints"] as const,
    list: (filters: Record<string, unknown>) => ["complaints", "list", filters] as const,
    detail: (id: string) => ["complaints", "detail", id] as const,
  },
  notices: {
    all: ["notices"] as const,
    list: (filters: Record<string, unknown>) => ["notices", "list", filters] as const,
    detail: (id: string) => ["notices", "detail", id] as const,
  },
  files: {
    detail: (id: string) => ["files", id] as const,
  },
} as const;
