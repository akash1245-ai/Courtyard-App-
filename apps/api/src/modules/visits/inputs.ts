import {
  isoDateTimeSchema,
  LIMITS,
  mobileInputSchema,
  multilineText,
  pageQuerySchema,
  plainText,
  uuidSchema,
  VISIT_STATES,
} from "@courtyard/contracts";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { z } from "zod";

const visitDateSchema = isoDateTimeSchema.refine((value) => {
  const timestamp = new Date(value);
  return (
    /T\d{2}:\d{2}:\d{2}/.test(value) &&
    Number.isFinite(timestamp.getTime()) &&
    timestamp.getUTCFullYear() >= 1 &&
    timestamp.getUTCFullYear() <= 9999
  );
}, "Enter a valid date and time.");
const visitFields = {
  visitorName: multilineText(LIMITS.visitorNameMin, LIMITS.visitorNameMax).refine(
    (value) => !/[\t\n]/.test(value),
    "Enter the visitor’s name on one line.",
  ),
  purpose: multilineText(LIMITS.purposeMin, LIMITS.purposeMax).refine(
    (value) => !value.includes("\t"),
    "Tabs are not allowed.",
  ),
  mobile: mobileInputSchema.transform((value, context) => {
    const phone = parsePhoneNumberFromString(value, { extract: false });
    // Match the storage constraint as well as the numbering plan.
    if (!phone?.isValid() || phone.ext || !/^\+[1-9]\d{7,14}$/.test(phone.number)) {
      context.addIssue({ code: "custom", message: "Enter a valid international phone number." });
      return z.NEVER;
    }
    return phone.number;
  }),
};

export const inviteSchema = z.strictObject({
  ...visitFields,
  expectedAt: visitDateSchema.transform((value) => new Date(value)),
});

export const walkInSchema = z.strictObject({
  ...visitFields,
  flatId: uuidSchema.transform((value) => value.toLowerCase()),
});

export const visitsQuerySchema = z
  .strictObject({
    ...pageQuerySchema.shape,
    flatId: uuidSchema.transform((value) => value.toLowerCase()).optional(),
    from: visitDateSchema.optional(),
    before: visitDateSchema.optional(),
    status: z.enum(VISIT_STATES).optional(),
    search: plainText(1, LIMITS.visitorNameMax).optional(),
  })
  .refine(({ from, before }) => !from || !before || Date.parse(from) <= Date.parse(before), {
    path: ["before"],
    message: "The end of the interval must not precede its start.",
  });

export type NewVisit =
  | { source: "invite"; body: z.infer<typeof inviteSchema> }
  | { source: "walk_in"; body: z.infer<typeof walkInSchema> };

export type VisitsQuery = z.infer<typeof visitsQuerySchema>;
