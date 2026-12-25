import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { jitteredInterval, POLL_FEED_MS, POLL_GATE_MS } from "@/shared/polling";
import { queryKeys } from "@/shared/queries";
import {
  approveVisit,
  createInvite,
  createWalkIn,
  enterVisit,
  exitVisit,
  getVisit,
  listBlocks,
  listFlats,
  listVisits,
  rejectVisit,
} from "./api";
import type { InviteInput, VisitListFilters, WalkInInput } from "./types";

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

/** List visits with filters. Polls at feed interval. */
export function useVisits(
  filters: VisitListFilters,
  options?: { poll?: boolean; pollMs?: number },
) {
  return useQuery({
    queryKey: queryKeys.visits.list(filters as Record<string, unknown>),
    queryFn: () => listVisits(filters),
    refetchInterval: options?.poll ? jitteredInterval(options.pollMs ?? POLL_FEED_MS) : false,
  });
}

/** Gate list — polls at gate interval (5s). */
export function useGateVisits(filters: VisitListFilters) {
  return useQuery({
    queryKey: queryKeys.visits.gate(filters as Record<string, unknown>),
    queryFn: () => listVisits(filters),
    refetchInterval: jitteredInterval(POLL_GATE_MS),
  });
}

/** Single visit detail. Polls at feed interval when enabled. */
export function useVisit(id: string | undefined, options?: { poll?: boolean }) {
  return useQuery({
    queryKey: queryKeys.visits.detail(id ?? ""),
    queryFn: () => getVisit(id!),
    enabled: !!id,
    refetchInterval: options?.poll ? jitteredInterval(POLL_FEED_MS) : false,
  });
}

/** Blocks for walk-in flat picker. Long staleTime. */
export function useBlocks() {
  return useQuery({
    queryKey: queryKeys.blocks,
    queryFn: () => listBlocks(),
    staleTime: 10 * 60 * 1000,
  });
}

/** Flats within a block for walk-in flat picker. */
export function useFlats(blockId: string | undefined) {
  return useQuery({
    queryKey: [...queryKeys.flats, blockId ?? ""],
    queryFn: () => listFlats(blockId!),
    enabled: !!blockId,
    staleTime: 10 * 60 * 1000,
  });
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

function useInvalidateVisits() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });
  };
}

/** Resident creates an invite. */
export function useCreateInvite() {
  const invalidate = useInvalidateVisits();
  return useMutation({
    mutationFn: ({ input, idempotencyKey }: { input: InviteInput; idempotencyKey: string }) =>
      createInvite(input, idempotencyKey),
    onSuccess: invalidate,
  });
}

/** Security records a walk-in. */
export function useCreateWalkIn() {
  const invalidate = useInvalidateVisits();
  return useMutation({
    mutationFn: ({ input, idempotencyKey }: { input: WalkInInput; idempotencyKey: string }) =>
      createWalkIn(input, idempotencyKey),
    onSuccess: invalidate,
  });
}

/** Resident approves a pending visit. */
export function useApproveVisit() {
  const invalidate = useInvalidateVisits();
  return useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) => approveVisit(id, version),
    onSuccess: invalidate,
  });
}

/** Resident rejects a pending visit. */
export function useRejectVisit() {
  const invalidate = useInvalidateVisits();
  return useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) => rejectVisit(id, version),
    onSuccess: invalidate,
  });
}

/** Security confirms entry. */
export function useEnterVisit() {
  const invalidate = useInvalidateVisits();
  return useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) => enterVisit(id, version),
    onSuccess: invalidate,
  });
}

/** Security records exit. */
export function useExitVisit() {
  const invalidate = useInvalidateVisits();
  return useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) => exitVisit(id, version),
    onSuccess: invalidate,
  });
}
