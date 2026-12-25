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
import { useCreateBlock } from "./hooks";
import styles from "./society.module.css";

const blockSchema = z.object({
  name: plainText(LIMITS.nameMin, LIMITS.nameMax),
});

type BlockFormValues = z.infer<typeof blockSchema>;

export function AddBlockForm() {
  const { announce } = useAnnouncer();
  const createMutation = useCreateBlock();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<BlockFormValues>({
    resolver: zodResolver(blockSchema),
    defaultValues: { name: "" },
  });

  const onSubmit = async (values: BlockFormValues) => {
    setServerError(null);
    try {
      await createMutation.mutateAsync({ name: values.name });
      announce("Block added.");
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
          <FormField label="Block name" htmlFor="block-name" error={errors.name?.message}>
            <input
              id="block-name"
              className="input"
              placeholder="e.g. Tower A"
              aria-invalid={Boolean(errors.name)}
              {...register("name")}
            />
          </FormField>
        </div>
        <Button type="submit" variant="primary" loading={pending} disabled={pending}>
          <Plus size={16} aria-hidden="true" />
          Add block
        </Button>
      </div>
      {serverError ? <InlineNotice tone="danger">{serverError}</InlineNotice> : null}
    </form>
  );
}
