import { LIMITS, plainText } from "@courtyard/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ApiError } from "@/shared/api/client";
import { applyServerErrors, toErrorSummaryItems } from "@/shared/validation";
import { Button } from "@/ui/Button";
import { ErrorSummary, type ErrorSummaryItem } from "@/ui/ErrorSummary";
import { FormField } from "@/ui/FormField";
import { InlineNotice } from "@/ui/InlineNotice";
import { useAnnouncer } from "@/ui/LiveRegion";
import { useUpdateSociety } from "./hooks";
import styles from "./society.module.css";
import type { Society } from "./types";

const societySchema = z.object({
  name: plainText(LIMITS.nameMin, LIMITS.nameMax),
  address: plainText(LIMITS.addressMin, LIMITS.addressMax),
});

type SocietyFormValues = z.infer<typeof societySchema>;

export function SocietyProfileForm({ society }: { society: Society }) {
  const { announce } = useAnnouncer();
  const updateMutation = useUpdateSociety();
  const [serverError, setServerError] = useState<string | null>(null);
  const [summaryItems, setSummaryItems] = useState<ErrorSummaryItem[]>([]);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<SocietyFormValues>({
    resolver: zodResolver(societySchema),
    defaultValues: { name: society.name, address: society.address },
  });

  useEffect(() => {
    reset({ name: society.name, address: society.address });
  }, [society.name, society.address, reset]);

  const onSubmit = async (values: SocietyFormValues) => {
    setServerError(null);
    setSummaryItems([]);
    try {
      await updateMutation.mutateAsync({
        version: society.version,
        name: values.name,
        address: values.address,
      });
      announce("Society details updated.");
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

  const pending = isSubmitting || updateMutation.isPending;

  return (
    <div className={styles.section}>
      <h2 className={styles.sectionTitle}>Society profile</h2>
      <p className={styles.sectionDescription}>
        Update the society name and address shown to residents and staff.
      </p>
      <div className={styles.noticeStack}>
        {summaryItems.length > 0 ? (
          <ErrorSummary errors={summaryItems} title="Please fix the following" />
        ) : null}
        {serverError ? (
          <InlineNotice tone="danger" title="Could not save changes">
            {serverError}
          </InlineNotice>
        ) : null}
      </div>
      <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
        <FormField label="Society name" htmlFor="society-name" error={errors.name?.message}>
          <input
            id="society-name"
            className="input"
            aria-invalid={Boolean(errors.name)}
            {...register("name")}
          />
        </FormField>
        <FormField label="Address" htmlFor="society-address" error={errors.address?.message}>
          <textarea
            id="society-address"
            className="textarea"
            rows={3}
            aria-invalid={Boolean(errors.address)}
            {...register("address")}
          />
        </FormField>
        <Button type="submit" variant="primary" loading={pending} disabled={pending || !isDirty}>
          Save changes
        </Button>
      </form>
    </div>
  );
}
