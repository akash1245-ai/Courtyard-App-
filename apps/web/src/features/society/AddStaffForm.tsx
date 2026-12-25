import { LIMITS, plainText } from "@courtyard/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ApiError } from "@/shared/api/client";
import { applyServerErrors } from "@/shared/validation";
import { Button } from "@/ui/Button";
import { FormField } from "@/ui/FormField";
import { InlineNotice } from "@/ui/InlineNotice";
import { useAnnouncer } from "@/ui/LiveRegion";
import { useCreateStaff } from "./hooks";
import styles from "./society.module.css";

const staffSchema = z.object({
  name: plainText(LIMITS.nameMin, LIMITS.nameMax),
  trade: plainText(LIMITS.tradeMin, LIMITS.tradeMax),
});

type StaffFormValues = z.infer<typeof staffSchema>;

export function AddStaffForm() {
  const { announce } = useAnnouncer();
  const createMutation = useCreateStaff();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<StaffFormValues>({
    resolver: zodResolver(staffSchema),
    defaultValues: { name: "", trade: "" },
  });

  const onSubmit = async (values: StaffFormValues) => {
    setServerError(null);
    try {
      await createMutation.mutateAsync({ name: values.name, trade: values.trade });
      announce("Staff member added.");
      reset();
    } catch (error) {
      if (error instanceof ApiError) {
        applyServerErrors(error, setError);
        if (error.fields.length === 0) setServerError(error.message);
      } else {
        setServerError("An unexpected error occurred. Please try again.");
      }
    }
  };

  const pending = isSubmitting || createMutation.isPending;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className={styles.inlineForm}>
        <div className={styles.inlineFormField}>
          <FormField label="Name" htmlFor="staff-name" error={errors.name?.message}>
            <input
              id="staff-name"
              className="input"
              aria-invalid={Boolean(errors.name)}
              {...register("name")}
            />
          </FormField>
        </div>
        <div className={styles.inlineFormField}>
          <FormField label="Trade" htmlFor="staff-trade" error={errors.trade?.message}>
            <input
              id="staff-trade"
              className="input"
              placeholder="e.g. Plumber"
              aria-invalid={Boolean(errors.trade)}
              {...register("trade")}
            />
          </FormField>
        </div>
        <Button type="submit" variant="primary" loading={pending} disabled={pending}>
          <Plus size={16} aria-hidden="true" />
          Add staff
        </Button>
      </div>
      {serverError ? <InlineNotice tone="danger">{serverError}</InlineNotice> : null}
    </form>
  );
}
