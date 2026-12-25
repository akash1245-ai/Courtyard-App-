import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { jitteredInterval, POLL_FEED_MS } from "@/shared/polling";
import { queryKeys } from "@/shared/queries";
import {
  createNoticeDraft,
  getNotice,
  listBlocks,
  listNotices,
  markNoticeRead,
  publishNotice,
  updateNotice,
} from "./api";
import type { NoticeFormInput, NoticeListFilters } from "./types";

/** Targeted notice feed with cursor pagination ("Load more" archive). */
export function useNotices(filters: NoticeListFilters, options?: { poll?: boolean }) {
  return useInfiniteQuery({
    queryKey: queryKeys.notices.list(filters as Record<string, unknown>),
    queryFn: ({ pageParam }) => listNotices(filters, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    refetchInterval: options?.poll ? jitteredInterval(POLL_FEED_MS) : false,
  });
}

/** Single notice detail. */
export function useNotice(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.notices.detail(id ?? ""),
    queryFn: () => getNotice(id!),
    enabled: !!id,
  });
}

/** Society blocks for the audience picker. Long staleTime. */
export function useBlocks() {
  return useQuery({
    queryKey: queryKeys.blocks,
    queryFn: () => listBlocks(),
    staleTime: 10 * 60 * 1000,
  });
}

function useInvalidateNotices() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: queryKeys.notices.all });
}

/** Admin creates a draft. */
export function useCreateNotice() {
  const invalidate = useInvalidateNotices();
  return useMutation({
    mutationFn: ({
      input,
      files,
      idempotencyKey,
    }: {
      input: NoticeFormInput;
      files: File[];
      idempotencyKey: string;
    }) => createNoticeDraft(input, files, idempotencyKey),
    onSuccess: invalidate,
  });
}

/** Admin replaces a notice's content, audience and attachments. */
export function useUpdateNotice() {
  const invalidate = useInvalidateNotices();
  return useMutation({
    mutationFn: ({
      id,
      input,
      files,
      version,
      keepFileIds,
    }: {
      id: string;
      input: NoticeFormInput;
      files: File[];
      version: number;
      keepFileIds: string[];
    }) => updateNotice(id, input, files, version, keepFileIds),
    onSuccess: invalidate,
  });
}

/** Admin publishes a draft. */
export function usePublishNotice() {
  const invalidate = useInvalidateNotices();
  return useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) => publishNotice(id, version),
    onSuccess: invalidate,
  });
}

/** Resident records a read receipt; updates the detail cache and refreshes feeds. */
export function useMarkNoticeRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) => markNoticeRead(id, version),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.notices.detail(updated.id), updated);
      queryClient.invalidateQueries({ queryKey: queryKeys.notices.all });
    },
  });
}
