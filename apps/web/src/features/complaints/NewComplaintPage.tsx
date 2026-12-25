import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_CATEGORY_LABELS,
  LIMITS,
  MAX_FILE_BYTES,
  multilineText,
} from "@courtyard/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { ApiError } from "@/shared/api/client";
import { toErrorSummaryItems } from "@/shared/validation";
import { Button } from "@/ui/Button";
import { ErrorSummary, type ErrorSummaryItem } from "@/ui/ErrorSummary";
import { FilePicker, type FilePickerFile } from "@/ui/FilePicker";
import { FormField } from "@/ui/FormField";
import { InlineNotice } from "@/ui/InlineNotice";
import { useAnnouncer } from "@/ui/LiveRegion";
import { PageHeading } from "@/ui/PageHeading";
import { SectionCard } from "@/ui/SectionCard";
import styles from "./complaints.module.css";
import { useCreateComplaint } from "./hooks";

const complaintSchema = z.object({
  category: z.enum(COMPLAINT_CATEGORIES),
  description: multilineText(LIMITS.complaintDescriptionMin, LIMITS.complaintDescriptionMax),
});

type ComplaintFormValues = z.infer<typeof complaintSchema>;

const ACCEPTED_IMAGE_TYPES: ReadonlySet<string> = new Set(["image/jpeg", "image/png"]);

export function NewComplaintPage() {
  const navigate = useNavigate();
  const { announce } = useAnnouncer();
  const createComplaintMutation = useCreateComplaint();
  const [files, setFiles] = useState<FilePickerFile[]>([]);
  const [imageError, setImageError] = useState<string | undefined>(undefined);
  const [serverError, setServerError] = useState<string | null>(null);
  const [summaryItems, setSummaryItems] = useState<ErrorSummaryItem[]>([]);
  const idempotencyKey = useRef(crypto.randomUUID());

  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ComplaintFormValues>({
    resolver: zodResolver(complaintSchema),
    defaultValues: {
      category: COMPLAINT_CATEGORIES[0] ?? "maintenance",
      description: "",
    },
  });

  const categoryValue = watch("category");
  const descriptionValue = watch("description") ?? "";

  // Reuse the key for unchanged retries; edit the payload to start a new operation.
  // biome-ignore lint/correctness/useExhaustiveDependencies: payload changes intentionally rotate the key
  useEffect(() => {
    idempotencyKey.current = crypto.randomUUID();
  }, [categoryValue, descriptionValue, files]);

  const handleFilesChange = (nextFiles: FilePickerFile[]) => {
    const hasUnsupportedType = nextFiles.some((item) => !ACCEPTED_IMAGE_TYPES.has(item.file.type));
    if (hasUnsupportedType) {
      for (const item of nextFiles) URL.revokeObjectURL(item.previewUrl);
      setFiles([]);
      setImageError("Choose a JPEG or PNG image.");
      return;
    }
    setFiles(nextFiles);
    setImageError(undefined);
  };

  const onSubmit = async (values: ComplaintFormValues) => {
    setServerError(null);
    setSummaryItems([]);
    setImageError(undefined);
    const selectedFile = files[0]?.file;

    try {
      const complaint = await createComplaintMutation.mutateAsync({
        input: {
          category: values.category,
          description: values.description,
          ...(selectedFile ? { image: selectedFile } : {}),
        },
        idempotencyKey: idempotencyKey.current,
      });
      announce("Complaint reported. You can follow its progress here.");
      navigate("/complaints/" + complaint.id, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        let mappedCount = 0;
        for (const field of error.fields) {
          if (field.path === "image") {
            setImageError(field.message);
            mappedCount += 1;
          } else if (field.path === "category" || field.path === "description") {
            setError(field.path, { type: "server", message: field.message });
            mappedCount += 1;
          }
        }
        const summary = toErrorSummaryItems(
          error.fields.filter((field) => field.path === "category" || field.path === "description"),
        );
        if (summary.length > 0) setSummaryItems(summary);
        if (error.fields.length === 0 || mappedCount < error.fields.length) {
          setServerError(error.message);
        }
        if (error.code === "IDEMPOTENCY_CONFLICT") {
          idempotencyKey.current = crypto.randomUUID();
        }
      } else {
        setServerError(
          "An unexpected error occurred. Your entries are still here; please try again.",
        );
      }
    }
  };

  const pending = isSubmitting || createComplaintMutation.isPending;

  return (
    <div className={styles.page}>
      <Link to="/complaints" className={styles.backLink}>
        <Button variant="ghost" type="button">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to complaints
        </Button>
      </Link>

      <PageHeading
        title="Report an issue"
        description="Describe the problem and add a photo if it helps the maintenance team."
      />

      <SectionCard>
        <div className={styles.noticeStack}>
          {summaryItems.length > 0 ? (
            <ErrorSummary errors={summaryItems} title="Please fix the following" />
          ) : null}
          {serverError ? (
            <InlineNotice tone="danger" title="Could not report the issue">
              {serverError} Your entries are still here, so you can try again.
            </InlineNotice>
          ) : null}
        </div>

        <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
          <FormField label="Category" htmlFor="complaint-category" error={errors.category?.message}>
            <select
              id="complaint-category"
              className="select"
              aria-invalid={Boolean(errors.category)}
              {...register("category")}
            >
              {COMPLAINT_CATEGORIES.map((value) => (
                <option key={value} value={value}>
                  {COMPLAINT_CATEGORY_LABELS[value]}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            label="What needs attention?"
            htmlFor="complaint-description"
            hint={descriptionValue.length + "/" + LIMITS.complaintDescriptionMax + " characters"}
            error={errors.description?.message}
          >
            <textarea
              id="complaint-description"
              className="textarea"
              rows={7}
              maxLength={LIMITS.complaintDescriptionMax}
              placeholder="Include the location and what you have noticed."
              aria-invalid={Boolean(errors.description)}
              {...register("description")}
            />
          </FormField>

          <FilePicker
            label="Add a photo (optional)"
            accept="image/jpeg,image/png"
            maxFiles={1}
            maxBytes={MAX_FILE_BYTES}
            files={files}
            onChange={handleFilesChange}
            error={imageError}
            hint="JPEG or PNG, up to 5 MiB. You can preview or remove it before submitting."
            disabled={pending}
          />

          <Button
            type="submit"
            variant="primary"
            className={styles.submitAction}
            loading={pending}
            disabled={pending}
            fullWidth
          >
            <Send size={16} aria-hidden="true" />
            Report issue
          </Button>
        </form>
      </SectionCard>
    </div>
  );
}
