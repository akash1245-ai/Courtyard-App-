import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/shared/queries";
import {
  createBlock,
  createFlat,
  createResident,
  createStaff,
  listBlocks,
  listFlats,
  listResidents,
  listStaff,
  updateResident,
  updateSociety,
} from "./api";
import type {
  CreateBlockInput,
  CreateFlatInput,
  CreateResidentInput,
  CreateStaffInput,
  UpdateResidentInput,
  UpdateSocietyInput,
} from "./types";

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

/** List all blocks. Long staleTime — blocks rarely change mid-session. */
export function useBlocks() {
  return useQuery({
    queryKey: queryKeys.blocks,
    queryFn: () => listBlocks(),
    staleTime: 5 * 60 * 1000,
  });
}

/** List flats, optionally filtered by block. */
export function useFlats(blockId?: string) {
  return useQuery({
    queryKey: [...queryKeys.flats, blockId ?? "all"],
    queryFn: () => listFlats(blockId),
    staleTime: 5 * 60 * 1000,
  });
}

/** List all flats across blocks (for flatId -> label lookup). */
export function useAllFlats() {
  return useQuery({
    queryKey: [...queryKeys.flats, "all"],
    queryFn: () => listFlats(),
    staleTime: 5 * 60 * 1000,
  });
}

/** List staff (admin only). */
export function useStaff() {
  return useQuery({
    queryKey: queryKeys.staff,
    queryFn: () => listStaff(),
  });
}

/** List residents (admin only). */
export function useResidents() {
  return useQuery({
    queryKey: queryKeys.residents,
    queryFn: () => listResidents(),
  });
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

/** Admin updates society name and address. */
export function useUpdateSociety() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateSocietyInput) => updateSociety(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.society });
    },
  });
}

/** Admin adds a block. */
export function useCreateBlock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateBlockInput) => createBlock(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.blocks });
    },
  });
}

/** Admin adds a flat. */
export function useCreateFlat() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateFlatInput) => createFlat(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.flats });
    },
  });
}

/** Admin adds a staff member. */
export function useCreateStaff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateStaffInput) => createStaff(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.staff });
    },
  });
}

/** Admin adds a resident. */
export function useCreateResident() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateResidentInput) => createResident(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.residents });
    },
  });
}

/** Admin updates a resident (name, flat, active status). */
export function useUpdateResident() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateResidentInput }) =>
      updateResident(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.residents });
    },
  });
}
