import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { jitteredInterval, POLL_FEED_MS } from "@/shared/polling";
import { queryKeys } from "@/shared/queries";
import {
  addComplaintUpdate,
  assignComplaint,
  createComplaint,
  getComplaint,
  listComplaints,
  listStaff,
  updateComplaintPriority,
  updateComplaintStatus,
} from "./api";
import type {
  Complaint,
  ComplaintFilters,
  ComplaintNextStatus,
  ComplaintPriority,
  ComplaintUpdateKind,
  CreateComplaintInput,
} from "./types";

interface QueryOptions {
  poll?: boolean;
  enabled?: boolean;
}

/** Cursor-paginated complaint list, optionally refreshed at the feed interval. */
export function useComplaints(filters: ComplaintFilters, options?: QueryOptions) {
  return useInfiniteQuery({
    queryKey: queryKeys.complaints.list(filters as Record<string, unknown>),
    queryFn: ({ pageParam }) =>
      listComplaints({ ...filters, cursor: pageParam, limit: filters.limit ?? 20 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: options?.enabled ?? true,
    refetchInterval: options?.poll ? jitteredInterval(POLL_FEED_MS) : false,
  });
}

/** Single complaint detail with files and updates. */
export function useComplaint(id: string | undefined, options?: QueryOptions) {
  return useQuery({
    queryKey: queryKeys.complaints.detail(id ?? ""),
    queryFn: () => getComplaint(id!),
    enabled: Boolean(id) && (options?.enabled ?? true),
    refetchInterval: options?.poll ? jitteredInterval(POLL_FEED_MS) : false,
  });
}

/** Staff choices for admin assignment. */
export function useStaff(enabled = true) {
  return useQuery({
    queryKey: queryKeys.staff,
    queryFn: () => listStaff(),
    enabled,
    staleTime: 10 * 60 * 1000,
  });
}

function useInvalidateComplaints() {
  const queryClient = useQueryClient();
  return (complaint: Complaint) => {
    queryClient.setQueryData(queryKeys.complaints.detail(complaint.id), complaint);
    void queryClient.invalidateQueries({ queryKey: queryKeys.complaints.all });
  };
}

export function useCreateComplaint() {
  const invalidate = useInvalidateComplaints();
  return useMutation({
    mutationFn: ({
      input,
      idempotencyKey,
    }: {
      input: CreateComplaintInput;
      idempotencyKey: string;
    }) => createComplaint(input, idempotencyKey),
    onSuccess: invalidate,
  });
}

export function useAssignComplaint() {
  const invalidate = useInvalidateComplaints();
  return useMutation({
    mutationFn: ({ id, version, staffId }: { id: string; version: number; staffId: string }) =>
      assignComplaint(id, version, staffId),
    onSuccess: invalidate,
  });
}

export function useUpdateComplaintPriority() {
  const invalidate = useInvalidateComplaints();
  return useMutation({
    mutationFn: ({
      id,
      version,
      priority,
    }: {
      id: string;
      version: number;
      priority: ComplaintPriority;
    }) => updateComplaintPriority(id, version, priority),
    onSuccess: invalidate,
  });
}

export function useUpdateComplaintStatus() {
  const invalidate = useInvalidateComplaints();
  return useMutation({
    mutationFn: ({
      id,
      version,
      status,
      resolution,
    }: {
      id: string;
      version: number;
      status: ComplaintNextStatus;
      resolution?: string;
    }) => updateComplaintStatus(id, version, status, resolution),
    onSuccess: invalidate,
  });
}

export function useAddComplaintUpdate() {
  const invalidate = useInvalidateComplaints();
  return useMutation({
    mutationFn: ({
      id,
      version,
      kind,
      body,
    }: {
      id: string;
      version: number;
      kind: ComplaintUpdateKind;
      body: string;
    }) => addComplaintUpdate(id, version, kind, body),
    onSuccess: invalidate,
  });
}
