import { api, apiMultipart, getCsrfToken, unwrap } from "@/shared/api/client";
import type { BlockPage, Notice, NoticeFormInput, NoticeListFilters, NoticePage } from "./types";

function csrfHeader(): { "X-CSRF-Token": string } {
  return { "X-CSRF-Token": getCsrfToken() ?? "" };
}

/** GET /notices — targeted feed with category/published/unread filters and cursor pagination. */
export async function listNotices(
  filters: NoticeListFilters,
  cursor?: string,
): Promise<NoticePage> {
  return unwrap(
    api.GET("/notices", {
      params: {
        query: {
          category: filters.category,
          published: filters.published,
          unread: filters.unread,
          cursor,
          limit: filters.limit,
        },
      },
    }),
  );
}

/** GET /notices/{id} — single notice with attachments and read receipt. */
export async function getNotice(id: string): Promise<Notice> {
  return unwrap(api.GET("/notices/{id}", { params: { path: { id } } }));
}

/** GET /blocks — society blocks for the audience picker. */
export async function listBlocks(): Promise<BlockPage> {
  return unwrap(api.GET("/blocks", { params: { query: { limit: 100 } } }));
}

/**
 * Multipart body for POST /notices and PUT /notices/{id}.
 * Array fields (blockIds, keepFileIds) repeat once per value; files go under "attachments".
 */
export function noticeFormData(
  input: NoticeFormInput,
  files: File[],
  options: { version?: number; keepFileIds?: string[] } = {},
): FormData {
  const form = new FormData();
  form.append("title", input.title);
  form.append("body", input.body);
  form.append("category", input.category);
  form.append("audience", input.audience);
  for (const blockId of input.blockIds) form.append("blockIds", blockId);
  if (options.version !== undefined) form.append("version", String(options.version));
  for (const fileId of options.keepFileIds ?? []) form.append("keepFileIds", fileId);
  for (const file of files) form.append("attachments", file, file.name);
  return form;
}

/** POST /notices — create a draft (admin). Idempotency-Key is required by the API. */
export async function createNoticeDraft(
  input: NoticeFormInput,
  files: File[],
  idempotencyKey: string,
): Promise<Notice> {
  return apiMultipart<Notice>("/notices", noticeFormData(input, files), { idempotencyKey });
}

/** PUT /notices/{id} — replace content, audience and attachments (admin). */
export async function updateNotice(
  id: string,
  input: NoticeFormInput,
  files: File[],
  version: number,
  keepFileIds: string[],
): Promise<Notice> {
  return apiMultipart<Notice>(
    "/notices/" + encodeURIComponent(id),
    noticeFormData(input, files, { version, keepFileIds }),
    { method: "PUT" },
  );
}

/** POST /notices/{id}/publish — publish a draft (admin). */
export async function publishNotice(id: string, version: number): Promise<Notice> {
  return unwrap(
    api.POST("/notices/{id}/publish", {
      params: { header: csrfHeader(), path: { id } },
      body: { version },
    }),
  );
}

/** PUT /notices/{id}/read — record the resident's read receipt for this version. */
export async function markNoticeRead(id: string, version: number): Promise<Notice> {
  return unwrap(
    api.PUT("/notices/{id}/read", {
      params: { header: csrfHeader(), path: { id } },
      body: { version },
    }),
  );
}
