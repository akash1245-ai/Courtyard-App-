import type { components } from "@courtyard/contracts";
import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "./api/client";
import { DEFAULT_TIMEZONE } from "./format";
import { queryKeys } from "./queries";

export type Society = components["schemas"]["Society"];

/**
 * Fetch the caller's society. Long staleTime — society metadata rarely
 * changes mid-session. Falls back to DEFAULT_TIMEZONE when unavailable.
 */
export function useSociety() {
  return useQuery({
    queryKey: queryKeys.society,
    queryFn: () => unwrap(api.GET("/society")),
    staleTime: 10 * 60 * 1000, // 10 minutes
    gcTime: 30 * 60 * 1000,
    retry: (failureCount, error) => {
      // Don't retry auth/permission failures.
      if (error && typeof error === "object" && "status" in error) {
        const status = (error as { status: number }).status;
        if (status === 401 || status === 403 || status === 404) return false;
      }
      return failureCount < 2;
    },
  });
}

/** Society IANA timezone with sensible fallback. */
export function useSocietyTimezone(): string {
  const { data } = useSociety();
  return data?.timezone ?? DEFAULT_TIMEZONE;
}
