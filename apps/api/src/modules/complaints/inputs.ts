import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATES,
  LIMITS,
  multilineText,
  pageQuerySchema,
  uuidSchema,
  versionSchema,
} from "@courtyard/contracts";
import { z } from "zod";

function complaintText(min: number, max: number) {
  return multilineText(min, max).refine(
    (value) => !/[\t\u0080-\u009f]/.test(value),
    "Control characters are not allowed.",
  );
}

export const complaintFormSchema = z.strictObject({
  category: z.enum(COMPLAINT_CATEGORIES),
  description: complaintText(LIMITS.complaintDescriptionMin, LIMITS.complaintDescriptionMax),
});

export const complaintQuerySchema = z.strictObject({
  ...pageQuerySchema.shape,
  category: z.enum(COMPLAINT_CATEGORIES).optional(),
  status: z.enum(COMPLAINT_STATES).optional(),
  priority: z.enum(COMPLAINT_PRIORITIES).optional(),
});

export const assignmentSchema = z.strictObject({
  version: versionSchema,
  staffId: uuidSchema.transform((value) => value.toLowerCase()),
});

export const prioritySchema = z.strictObject({
  version: versionSchema,
  priority: z.enum(COMPLAINT_PRIORITIES),
});

export const statusSchema = z
  .strictObject({
    version: versionSchema,
    status: z.enum(["in_progress", "resolved", "closed"]),
    resolution: complaintText(LIMITS.resolutionMin, LIMITS.resolutionMax).optional(),
  })
  .superRefine(({ status, resolution }, context) => {
    if (status === "resolved" && resolution === undefined) {
      context.addIssue({
        code: "custom",
        path: ["resolution"],
        message: "Describe the resolution.",
      });
    } else if (status !== "resolved" && resolution !== undefined) {
      context.addIssue({
        code: "custom",
        path: ["resolution"],
        message: "Provide a resolution only when resolving a complaint.",
      });
    }
  });

export const commentSchema = z.strictObject({
  version: versionSchema,
  kind: z.enum(["comment", "feedback"]),
  body: complaintText(LIMITS.commentMin, LIMITS.commentMax),
});

export type ComplaintForm = z.infer<typeof complaintFormSchema>;
export type ComplaintQuery = z.infer<typeof complaintQuerySchema>;
export type ComplaintChange =
  | ({ kind: "assignment" } & z.infer<typeof assignmentSchema>)
  | ({ kind: "priority" } & z.infer<typeof prioritySchema>)
  | ({ kind: "status" } & z.infer<typeof statusSchema>)
  | z.infer<typeof commentSchema>;
