import {
  LIMITS,
  MAX_NOTICE_FILES,
  multilineText,
  NOTICE_AUDIENCES,
  NOTICE_TOPICS,
  pageQuerySchema,
  plainText,
  uuidSchema,
  versionSchema,
} from "@courtyard/contracts";
import type { Request } from "express";
import { z } from "zod";
import { sha256Hex } from "../../platform/crypto";
import { validationFailed } from "../../platform/errors";
import { parseMultipart } from "../../platform/multipart";
import { parseRecord } from "../../platform/validate";
import { validateUpload } from "../files/upload-validation";

const uuid = uuidSchema.transform((value) => value.toLowerCase());
const distinct = (ids: string[]) => new Set(ids).size === ids.length;
const booleanFilter = z
  .enum(["true", "false"])
  .transform((value) => value === "true")
  .optional();

export const noticeQuerySchema = z.strictObject({
  ...pageQuerySchema.shape,
  category: z.enum(NOTICE_TOPICS).optional(),
  published: booleanFilter,
  unread: booleanFilter,
});

const noticeShape = {
  title: plainText(LIMITS.noticeTitleMin, LIMITS.noticeTitleMax).refine(
    (value) => !/[\r\n\t]/.test(value),
    "Use a single line for the title.",
  ),
  body: multilineText(LIMITS.noticeBodyMin, LIMITS.noticeBodyMax).refine(
    (value) => !value.includes("\t"),
    "Control characters are not allowed.",
  ),
  category: z.enum(NOTICE_TOPICS),
  audience: z.enum(NOTICE_AUDIENCES),
  blockIds: z.array(uuid).refine(distinct, "Select each block once.").default([]),
};

export const createNoticeSchema = z.strictObject(noticeShape);
export const editNoticeSchema = z.strictObject({
  ...noticeShape,
  version: z.string().regex(/^\d+$/).transform(Number).pipe(versionSchema),
  keepFileIds: z
    .array(uuid)
    .max(MAX_NOTICE_FILES)
    .refine(distinct, "Select each file once.")
    .default([]),
});

export type NoticeQuery = z.infer<typeof noticeQuerySchema>;
export type DraftInput = z.infer<typeof createNoticeSchema>;
export type EditInput = z.infer<typeof editNoticeSchema>;
export type NoticeAttachment = Awaited<ReturnType<typeof validateUpload>>;

/** Validate the audience shape independently of block ownership checks. */
export function checkAudience(audience: DraftInput["audience"], blockIds: string[]): void {
  if (audience === "all" && blockIds.length > 0) {
    throw validationFailed([
      { path: "blockIds", message: "Do not select blocks for an all-society notice." },
    ]);
  }
  if (audience === "blocks" && blockIds.length === 0) {
    throw validationFailed([{ path: "blockIds", message: "Select at least one block." }]);
  }
}

/** Parse contract fields and validate all uploads before the write transaction. */
export async function readNoticeForm<Content extends DraftInput>(
  req: Request,
  schema: z.ZodType<Content> & { shape: Record<string, unknown> },
  production: boolean,
) {
  const { fields, files } = await parseMultipart(req, {
    allowedFields: Object.keys(schema.shape),
    arrayFields: ["blockIds", "keepFileIds"],
    fileFields: { attachments: { maxCount: MAX_NOTICE_FILES } },
    // A valid 5,000-character body may exceed 16 KiB in UTF-8.
    maxFieldBytes: LIMITS.noticeBodyMax * 4,
  });
  const content = parseRecord(schema, fields);
  const keptCount =
    "keepFileIds" in content && Array.isArray(content.keepFileIds) ? content.keepFileIds.length : 0;
  checkAudience(content.audience, content.blockIds);
  if (keptCount + files.length > MAX_NOTICE_FILES) {
    throw validationFailed([
      { path: "attachments", message: "A notice can have up to three attachments." },
    ]);
  }

  const attachments: NoticeAttachment[] = [];
  const attachmentFingerprints: { filename: string; mime: string; digest: string }[] = [];
  for (const file of files) {
    const digest = sha256Hex(file.data);
    const upload = await validateUpload(file, { allowPdf: true, production });
    attachments.push(upload);
    attachmentFingerprints.push({ filename: upload.filename, mime: upload.mimetype, digest });
  }
  return {
    content: { ...content, blockIds: [...content.blockIds].sort() },
    attachments,
    attachmentFingerprints,
  };
}
