import { LIMITS, mobileInputSchema, plainText, uuidSchema } from "@courtyard/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, UserPlus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { ApiError } from "@/shared/api/client";
import { applyServerErrors, toErrorSummaryItems } from "@/shared/validation";
import { Button } from "@/ui/Button";
import { ErrorSummary, type ErrorSummaryItem } from "@/ui/ErrorSummary";
import { FormField } from "@/ui/FormField";
import { InlineNotice } from "@/ui/InlineNotice";
import { useAnnouncer } from "@/ui/LiveRegion";
import { LoadingSkeleton } from "@/ui/LoadingSkeleton";
import { PageHeading } from "@/ui/PageHeading";
import { SectionCard } from "@/ui/SectionCard";
import { useBlocks, useCreateWalkIn, useFlats } from "./hooks";
import styles from "./visits.module.css";

const walkInSchema = z.object({
  visitorName: plainText(LIMITS.visitorNameMin, LIMITS.visitorNameMax),
  mobile: mobileInputSchema,
  purpose: plainText(LIMITS.purposeMin, LIMITS.purposeMax),
  blockId: uuidSchema,
  flatId: uuidSchema,
});

type WalkInFormValues = z.infer<typeof walkInSchema>;

export function NewWalkInPage() {
  const navigate = useNavigate();
  const { announce } = useAnnouncer();
  const createWalkIn = useCreateWalkIn();

  const [serverError, setServerError] = useState<string | null>(null);
  const [summaryItems, setSummaryItems] = useState<ErrorSummaryItem[]>([]);

  const blocksQuery = useBlocks();

  const {
    register,
    handleSubmit,
    setError,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<WalkInFormValues>({
    resolver: zodResolver(walkInSchema),
    defaultValues: {
      visitorName: "",
      mobile: "",
      purpose: "",
      blockId: "",
      flatId: "",
    },
  });

  const selectedBlockId = watch("blockId");
  const flatsQuery = useFlats(selectedBlockId || undefined);

  const onSubmit = async (values: WalkInFormValues) => {
    setServerError(null);
    setSummaryItems([]);
    try {
      await createWalkIn.mutateAsync({
        input: {
          visitorName: values.visitorName,
          mobile: values.mobile,
          purpose: values.purpose,
          flatId: values.flatId,
        },
        idempotencyKey: crypto.randomUUID(),
      });
      announce("Walk-in recorded for " + values.visitorName + ".");
      navigate("/gate", { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        const mapped = applyServerErrors(err, setError);
        if (mapped.length > 0) {
          setSummaryItems(toErrorSummaryItems(err.fields));
        } else if (err.code === "FLAT_UNOCCUPIED") {
          setServerError("This flat has no active resident to approve the visit.");
        } else {
          setServerError(err.message);
        }
      } else {
        setServerError("An unexpected error occurred. Please try again.");
      }
    }
  };

  const handleBlockChange = (blockId: string) => {
    setValue("blockId", blockId);
    setValue("flatId", "");
  };

  return (
    <div className={styles.page}>
      <Link to="/gate">
        <Button variant="ghost">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to gate
        </Button>
      </Link>

      <PageHeading
        title="Record walk-in"
        description="Register a visitor arriving without an invite."
      />

      <SectionCard>
        {summaryItems.length > 0 ? (
          <ErrorSummary errors={summaryItems} title="Please fix the following" />
        ) : null}
        {serverError ? (
          <InlineNotice tone="danger" title="Could not record walk-in">
            {serverError}
          </InlineNotice>
        ) : null}

        <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className={styles.formRow}>
            <FormField label="Block" error={errors.blockId?.message} htmlFor="blockId">
              {blocksQuery.isLoading ? (
                <LoadingSkeleton rows={1} />
              ) : (
                <select
                  id="blockId"
                  {...register("blockId")}
                  onChange={(e) => handleBlockChange(e.target.value)}
                  aria-invalid={!!errors.blockId}
                >
                  <option value="">Select a block</option>
                  {(blocksQuery.data?.items ?? []).map((block) => (
                    <option key={block.id} value={block.id}>
                      {block.name}
                    </option>
                  ))}
                </select>
              )}
            </FormField>

            <FormField label="Flat" error={errors.flatId?.message} htmlFor="flatId">
              {flatsQuery.isLoading ? (
                <LoadingSkeleton rows={1} />
              ) : (
                <select
                  id="flatId"
                  {...register("flatId")}
                  disabled={!selectedBlockId}
                  aria-invalid={!!errors.flatId}
                >
                  <option value="">
                    {selectedBlockId ? "Select a flat" : "Select a block first"}
                  </option>
                  {(flatsQuery.data?.items ?? []).map((flat) => (
                    <option key={flat.id} value={flat.id}>
                      {flat.label}
                    </option>
                  ))}
                </select>
              )}
            </FormField>
          </div>

          <FormField label="Visitor name" error={errors.visitorName?.message} htmlFor="visitorName">
            <input
              id="visitorName"
              type="text"
              autoComplete="name"
              {...register("visitorName")}
              aria-invalid={!!errors.visitorName}
            />
          </FormField>

          <FormField
            label="Mobile number"
            hint="Include country code, e.g. +91 98765 43210"
            error={errors.mobile?.message}
            htmlFor="mobile"
          >
            <input
              id="mobile"
              type="tel"
              autoComplete="tel"
              {...register("mobile")}
              aria-invalid={!!errors.mobile}
            />
          </FormField>

          <FormField label="Purpose" error={errors.purpose?.message} htmlFor="purpose">
            <input
              id="purpose"
              type="text"
              placeholder="e.g. Delivery, Cab, Guest"
              {...register("purpose")}
              aria-invalid={!!errors.purpose}
            />
          </FormField>

          <InlineNotice tone="info" title="What happens next">
            The resident will be notified to approve this walk-in. They have 10 minutes to respond.
            Once approved, you can confirm entry.
          </InlineNotice>

          <Button
            type="submit"
            variant="primary"
            loading={isSubmitting || createWalkIn.isPending}
            disabled={isSubmitting || createWalkIn.isPending}
            fullWidth
          >
            <UserPlus size={16} aria-hidden="true" />
            Record walk-in
          </Button>
        </form>
      </SectionCard>
    </div>
  );
}
