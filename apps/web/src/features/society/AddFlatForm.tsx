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
import { useCreateFlat } from "./hooks";
import styles from "./society.module.css";
import type { Block } from "./types";

const flatSchema = z.object({
  blockId: z.uuid("Select a block."),
  label: plainText(LIMITS.labelMin, LIMITS.labelMax),
});

type FlatFormValues = z.infer<typeof flatSchema>;

export function AddFlatForm({ blocks }: { blocks: Block[] }) {
  const { announce } = useAnnouncer();
  const createMutation = useCreateFlat();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FlatFormValues>({
    resolver: zodResolver(flatSchema),
    defaultValues: { blockId: "", label: "" },
  });

  const onSubmit = async (values: FlatFormValues) => {
    setServerError(null);
    try {
      await createMutation.mutateAsync({ blockId: values.blockId, label: values.label });
      announce("Flat added.");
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

  if (blocks.length === 0) {
    return <p className={styles.emptyHint}>Add a block first before adding flats.</p>;
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className={styles.inlineForm}>
        <div className={styles.inlineFormField}>
          <FormField label="Block" htmlFor="flat-block" error={errors.blockId?.message}>
            <select
              id="flat-block"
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
        </div>
        <div className={styles.inlineFormField}>
          <FormField label="Flat label" htmlFor="flat-label" error={errors.label?.message}>
            <input
              id="flat-label"
              className="input"
              placeholder="e.g. 101"
              aria-invalid={Boolean(errors.label)}
              {...register("label")}
            />
          </FormField>
        </div>
        <Button type="submit" variant="primary" loading={pending} disabled={pending}>
          <Plus size={16} aria-hidden="true" />
          Add flat
        </Button>
      </div>
      {serverError ? <InlineNotice tone="danger">{serverError}</InlineNotice> : null}
    </form>
  );
}
