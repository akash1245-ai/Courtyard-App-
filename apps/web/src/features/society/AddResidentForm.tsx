import { emailSchema, LIMITS, passwordSchema, plainText } from "@courtyard/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ApiError } from "@/shared/api/client";
import { applyServerErrors, toErrorSummaryItems } from "@/shared/validation";
import { Button } from "@/ui/Button";
import { ErrorSummary, type ErrorSummaryItem } from "@/ui/ErrorSummary";
import { FormField } from "@/ui/FormField";
import { InlineNotice } from "@/ui/InlineNotice";
import { useAnnouncer } from "@/ui/LiveRegion";
import { useCreateResident } from "./hooks";
import styles from "./society.module.css";
import type { Block, Flat } from "./types";

const residentSchema = z.object({
  name: plainText(LIMITS.nameMin, LIMITS.nameMax),
  email: emailSchema,
  password: passwordSchema,
  blockId: z.uuid("Select a block."),
  flatId: z.uuid("Select a flat."),
});

type ResidentFormValues = z.infer<typeof residentSchema>;

export function AddResidentForm({
  blocks,
  flatsByBlock,
}: {
  blocks: Block[];
  flatsByBlock: (blockId: string) => Flat[];
}) {
  const { announce } = useAnnouncer();
  const createMutation = useCreateResident();
  const [serverError, setServerError] = useState<string | null>(null);
  const [summaryItems, setSummaryItems] = useState<ErrorSummaryItem[]>([]);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ResidentFormValues>({
    resolver: zodResolver(residentSchema),
    defaultValues: { name: "", email: "", password: "", blockId: "", flatId: "" },
  });

  const selectedBlockId = watch("blockId");
  const availableFlats = selectedBlockId ? flatsByBlock(selectedBlockId) : [];

  const onSubmit = async (values: ResidentFormValues) => {
    setServerError(null);
    setSummaryItems([]);
    try {
      await createMutation.mutateAsync({
        name: values.name,
        email: values.email,
        password: values.password,
        flatId: values.flatId,
      });
      announce("Resident added. Share the initial password with them securely.");
      reset();
    } catch (error) {
      if (error instanceof ApiError) {
        const mapped = applyServerErrors(error, setError);
        const summary = toErrorSummaryItems(error.fields.filter((f) => mapped.includes(f.path)));
        if (summary.length > 0) setSummaryItems(summary);
        if (mapped.length < error.fields.length || error.fields.length === 0) {
          setServerError(error.message);
        }
      } else {
        setServerError(
          "An unexpected error occurred. Your entries are still here; please try again.",
        );
      }
    }
  };

  const pending = isSubmitting || createMutation.isPending;

  if (blocks.length === 0) {
    return (
      <p className={styles.emptyHint}>Add blocks and flats in Settings before adding residents.</p>
    );
  }

  return (
    <div className={styles.section}>
      <h3 className={styles.sectionTitle}>Add a resident</h3>
      <div className={styles.noticeStack}>
        {summaryItems.length > 0 ? (
          <ErrorSummary errors={summaryItems} title="Please fix the following" />
        ) : null}
        {serverError ? (
          <InlineNotice tone="danger" title="Could not add resident">
            {serverError}
          </InlineNotice>
        ) : null}
      </div>
      <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
        <FormField label="Full name" htmlFor="resident-name" error={errors.name?.message}>
          <input
            id="resident-name"
            className="input"
            aria-invalid={Boolean(errors.name)}
            {...register("name")}
          />
        </FormField>
        <FormField label="Email" htmlFor="resident-email" error={errors.email?.message}>
          <input
            id="resident-email"
            type="email"
            className="input"
            aria-invalid={Boolean(errors.email)}
            {...register("email")}
          />
        </FormField>
        <FormField
          label="Initial password"
          htmlFor="resident-password"
          hint={`At least ${LIMITS.passwordMin} characters. Share this with the resident securely — it is never shown again.`}
          error={errors.password?.message}
        >
          <input
            id="resident-password"
            type="password"
            className="input"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.password)}
            {...register("password")}
          />
        </FormField>
        <div className={styles.formRow}>
          <FormField label="Block" htmlFor="resident-block" error={errors.blockId?.message}>
            <select
              id="resident-block"
              className="select"
              aria-invalid={Boolean(errors.blockId)}
              {...register("blockId")}
            >
              <option value="">Select a block</option>
              {blocks.map((block) => (
                <option key={block.id} value={block.id}>
                  {block.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Flat" htmlFor="resident-flat" error={errors.flatId?.message}>
            <select
              id="resident-flat"
              className="select"
              disabled={!selectedBlockId}
              aria-invalid={Boolean(errors.flatId)}
              {...register("flatId")}
            >
              <option value="">{selectedBlockId ? "Select a flat" : "Select a block first"}</option>
              {availableFlats.map((flat) => (
                <option key={flat.id} value={flat.id}>
                  {flat.label}
                </option>
              ))}
            </select>
          </FormField>
        </div>
        <Button type="submit" variant="primary" loading={pending} disabled={pending}>
          <Plus size={16} aria-hidden="true" />
          Add resident
        </Button>
      </form>
    </div>
  );
}
