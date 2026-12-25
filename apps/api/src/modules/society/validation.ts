import {
  emailSchema,
  LIMITS,
  multilineText,
  passwordSchema,
  plainText,
  uuidSchema,
  versionSchema,
} from "@courtyard/contracts";
import { z } from "zod";

const singleLine = (min: number, max: number) =>
  z
    .string()
    .refine((value) => !/\p{Cc}/u.test(value), "Control characters are not allowed.")
    .pipe(plainText(min, max));

export const nameInput = singleLine(LIMITS.nameMin, LIMITS.nameMax);
const labelInput = singleLine(LIMITS.labelMin, LIMITS.labelMax);
export const addressInput = z
  .string()
  .refine(
    (value) => !/\p{Cc}/u.test(value.replace(/[\r\n]/g, "")),
    "Control characters are not allowed.",
  )
  .pipe(multilineText(LIMITS.addressMin, LIMITS.addressMax));

const flatIdInput = uuidSchema.transform((value) => value.toLowerCase());

export const societyBody = z.strictObject({
  name: nameInput,
  address: addressInput,
  version: versionSchema,
});
export const blockBody = z.strictObject({ name: labelInput });
export const flatBody = z.strictObject({ blockId: flatIdInput, label: labelInput });
export const staffBody = z.strictObject({
  name: nameInput,
  trade: singleLine(LIMITS.tradeMin, LIMITS.tradeMax),
});
export const addResidentBody = z.strictObject({
  name: nameInput,
  email: emailSchema,
  password: passwordSchema,
  flatId: flatIdInput,
});
export const changeResidentBody = z.strictObject({
  name: nameInput,
  flatId: flatIdInput,
  active: z.boolean(),
  version: versionSchema,
});
