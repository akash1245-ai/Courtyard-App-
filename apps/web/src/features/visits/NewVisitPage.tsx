import {
  LIMITS,
  mobileInputSchema,
  plainText,
  VISIT_INVITE_VALID_HOURS,
} from "@courtyard/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Send } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { ApiError } from "@/shared/api/client";
import { formatDateTime, fromZonedDateTimeLocal, nowDateTimeLocal } from "@/shared/format";
import { useSocietyTimezone } from "@/shared/society";
import { applyServerErrors, toErrorSummaryItems } from "@/shared/validation";
import { Button } from "@/ui/Button";
import { ErrorSummary, type ErrorSummaryItem } from "@/ui/ErrorSummary";
import { FormField } from "@/ui/FormField";
import { InlineNotice } from "@/ui/InlineNotice";
import { useAnnouncer } from "@/ui/LiveRegion";
import { PageHeading } from "@/ui/PageHeading";
import { SectionCard } from "@/ui/SectionCard";
import { useCreateInvite } from "./hooks";
import styles from "./visits.module.css";

const inviteSchema = z.object({
  visitorName: plainText(LIMITS.visitorNameMin, LIMITS.visitorNameMax),
  mobile: mobileInputSchema,
  purpose: plainText(LIMITS.purposeMin, LIMITS.purposeMax),
  expectedAt: z.string().min(1, "Expected date and time is required."),
});

type InviteFormValues = z.infer<typeof inviteSchema>;

export function NewVisitPage() {
  const navigate = useNavigate();
  const tz = useSocietyTimezone();
  const { announce } = useAnnouncer();
  const createInvite = useCreateInvite();

  const [serverError, setServerError] = useState<string | null>(null);
  const [summaryItems, setSummaryItems] = useState<ErrorSummaryItem[]>([]);

  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<InviteFormValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: {
      visitorName: "",
      mobile: "",
      purpose: "",
      expectedAt: nowDateTimeLocal(tz),
    },
  });

  const expectedAtValue = watch("expectedAt");
  const expectedIso = expectedAtValue ? fromZonedDateTimeLocal(expectedAtValue, tz) : "";
  const expiresIso = expectedIso
    ? new Date(new Date(expectedIso).getTime() + VISIT_INVITE_VALID_HOURS * 3600_000).toISOString()
    : "";

  const onSubmit = async (values: InviteFormValues) => {
    setServerError(null);
    setSummaryItems([]);
    try {
      const expectedAt = fromZonedDateTimeLocal(values.expectedAt, tz);
      if (!expectedAt) {
        setError("expectedAt", { type: "manual", message: "Enter a valid date and time." });
        return;
      }
      const visit = await createInvite.mutateAsync({
        input: {
          visitorName: values.visitorName,
          mobile: values.mobile,
          purpose: values.purpose,
          expectedAt,
        },
        idempotencyKey: crypto.randomUUID(),
      });
      announce("Invite sent for " + values.visitorName + ".");
      navigate("/visits/" + visit.id, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        const mapped = applyServerErrors(err, setError);
        if (mapped.length > 0) {
          setSummaryItems(toErrorSummaryItems(err.fields));
        } else {
          setServerError(err.message);
        }
      } else {
        setServerError("An unexpected error occurred. Please try again.");
      }
    }
  };

  return (
    <div className={styles.page}>
      <Link to="/visits">
        <Button variant="ghost">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to visits
        </Button>
      </Link>

      <PageHeading
        title="Invite a visitor"
        description="They will appear at the gate once you approve."
      />

      <SectionCard>
        {summaryItems.length > 0 ? (
          <ErrorSummary errors={summaryItems} title="Please fix the following" />
        ) : null}
        {serverError ? (
          <InlineNotice tone="danger" title="Could not send invite">
            {serverError}
          </InlineNotice>
        ) : null}

        <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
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
              placeholder="e.g. Family visit, Delivery, Cab"
              {...register("purpose")}
              aria-invalid={!!errors.purpose}
            />
          </FormField>

          <FormField
            label="Expected date and time"
            error={errors.expectedAt?.message}
            htmlFor="expectedAt"
          >
            <input
              id="expectedAt"
              type="datetime-local"
              {...register("expectedAt")}
              aria-invalid={!!errors.expectedAt}
            />
          </FormField>

          {expectedIso ? (
            <InlineNotice tone="info" title="Validity preview">
              Valid from {formatDateTime(expectedIso, tz)} until {formatDateTime(expiresIso, tz)} (
              {""}
              {VISIT_INVITE_VALID_HOURS} hours after expected time).
            </InlineNotice>
          ) : null}

          <Button
            type="submit"
            variant="primary"
            loading={isSubmitting || createInvite.isPending}
            disabled={isSubmitting || createInvite.isPending}
            fullWidth
          >
            <Send size={16} aria-hidden="true" />
            Send invite
          </Button>
        </form>
      </SectionCard>
    </div>
  );
}
