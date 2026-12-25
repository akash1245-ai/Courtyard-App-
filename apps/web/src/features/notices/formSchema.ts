import {
  LIMITS,
  multilineText,
  NOTICE_AUDIENCES,
  NOTICE_TOPICS,
  plainText,
  uuidSchema,
} from "@courtyard/contracts";
import type { FieldPath, UseFormSetError } from "react-hook-form";
import { z } from "zod";
import type { ApiError } from "@/shared/api/client";

export const noticeSchema = z
  .object({
    title: plainText(LIMITS.noticeTitleMin, LIMITS.noticeTitleMax).refine(
      (value) => !/[\r\n\t]/.test(value),
      "Use a single line for the title.",
    ),
    body: multilineText(LIMITS.noticeBodyMin, LIMITS.noticeBodyMax),
    category: z.enum(NOTICE_TOPICS),
    audience: z.enum(NOTICE_AUDIENCES),
    blockIds: z.array(uuidSchema),
  })
  .superRefine((values, ctx) => {
    if (values.audience === "all" && values.blockIds.length > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["blockIds"],
        message: "Do not select blocks for an all-society notice.",
      });
    }
    if (values.audience === "blocks" && values.blockIds.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["blockIds"],
        message: "Select at least one block.",
      });
    }
  });

export type NoticeFormValues = z.infer<typeof noticeSchema>;

const TEXT_FIELD_NAMES = ["title", "body", "category", "audience", "blockIds"] as const;

/**
 * Map server Problem.fields onto the form. Returns how many text fields were
 * mapped plus any attachment-related messages for the file picker.
 */
export function mapServerFields(
  err: ApiError,
  setError: UseFormSetError<NoticeFormValues>,
): { mapped: number; fileMessages: string[] } {
  const fileMessages = err.fields
    .filter((f) => f.path === "attachments" || f.path === "keepFileIds")
    .map((f) => f.message);
  let mapped = 0;
  for (const field of err.fields) {
    const name = field.path.split(".")[0] ?? "";
    if ((TEXT_FIELD_NAMES as readonly string[]).includes(name)) {
      setError(name as FieldPath<NoticeFormValues>, { type: "server", message: field.message });
      mapped += 1;
    }
  }
  return { mapped, fileMessages };
}
