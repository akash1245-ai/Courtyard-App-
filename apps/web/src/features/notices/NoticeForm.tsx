import { LIMITS, MAX_NOTICE_FILES, NOTICE_TOPIC_LABELS, NOTICE_TOPICS } from "@courtyard/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Save, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { ApiError } from "@/shared/api/client";
import { queryKeys } from "@/shared/queries";
import { useUnsavedChanges } from "@/shared/useUnsavedChanges";
import { toErrorSummaryItems } from "@/shared/validation";
import { Button } from "@/ui/Button";
import { ConfirmDialog } from "@/ui/ConfirmDialog";
import { ErrorSummary, type ErrorSummaryItem } from "@/ui/ErrorSummary";
import { FilePicker, type FilePickerFile } from "@/ui/FilePicker";
import { FormField } from "@/ui/FormField";
import { InlineNotice } from "@/ui/InlineNotice";
import { useAnnouncer } from "@/ui/LiveRegion";
import { EmergencyFlag, NoticeTopicBadge } from "./components";
import { mapServerFields, type NoticeFormValues, noticeSchema } from "./formSchema";
import { useBlocks, useCreateNotice, usePublishNotice, useUpdateNotice } from "./hooks";
import styles from "./notices.module.css";
import type { Notice } from "./types";

interface NoticeFormProps {
  /** Existing notice when editing; omit to compose a new draft. */
  notice?: Notice;
}

export function NoticeForm({ notice }: NoticeFormProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { announce } = useAnnouncer();
  const blocksQuery = useBlocks();

  const createMutation = useCreateNotice();
  const updateMutation = useUpdateNotice();
  const publishMutation = usePublishNotice();

  const [newFiles, setNewFiles] = useState<FilePickerFile[]>([]);
  const [keptFileIds, setKeptFileIds] = useState<string[]>(
    () => notice?.files.map((f) => f.id) ?? [],
  );
  const [baselineFileIds, setBaselineFileIds] = useState<string[]>(
    () => notice?.files.map((f) => f.id) ?? [],
  );
  const [serverError, setServerError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [summaryItems, setSummaryItems] = useState<ErrorSummaryItem[]>([]);
  const [publishOpen, setPublishOpen] = useState(false);
  const [pendingNav, setPendingNav] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    reset,
    getValues,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<NoticeFormValues>({
    resolver: zodResolver(noticeSchema),
    defaultValues: {
      title: notice?.title ?? "",
      body: notice?.body ?? "",
      category: notice?.category ?? "general",
      audience: notice?.audience ?? "all",
      blockIds: notice?.blockIds ?? [],
    },
  });

  // Adopt a newly loaded notice version (initial load, or a refetch after a conflict).
  const loadedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const key = notice.id + ":" + notice.version;
    if (loadedRef.current === key) return;
    loadedRef.current = key;
    const fileIds = notice.files.map((f) => f.id);
    reset({
      title: notice.title,
      body: notice.body,
      category: notice.category,
      audience: notice.audience,
      blockIds: notice.blockIds,
    });
    setKeptFileIds(fileIds);
    setBaselineFileIds(fileIds);
    setNewFiles([]);
  }, [notice, reset]);

  const values = watch();
  const audience = values.audience;
  const blockIds = values.blockIds;
  const blocks = blocksQuery.data?.items;

  const removedCount = baselineFileIds.filter((id) => !keptFileIds.includes(id)).length;
  const dirty = isDirty || newFiles.length > 0 || removedCount > 0;
  const blocker = useUnsavedChanges(dirty);

  // Navigate only once the form is clean so the unsaved-changes blocker stands down.
  useEffect(() => {
    if (!pendingNav || dirty) return;
    const target = pendingNav;
    setPendingNav(null);
    navigate(target);
  }, [pendingNav, dirty, navigate]);

  // Switching to "all" clears any selected blocks — the API rejects all+blockIds
  // and the block picker is hidden in this mode, so clear automatically.
  useEffect(() => {
    if (audience === "all" && blockIds.length > 0) {
      setValue("blockIds", [], { shouldDirty: true });
    }
  }, [audience, blockIds.length, setValue]);

  const toggleBlock = (blockId: string) => {
    const next = blockIds.includes(blockId)
      ? blockIds.filter((id) => id !== blockId)
      : [...blockIds, blockId];
    setValue("blockIds", next, { shouldDirty: true, shouldValidate: true });
  };

  const markClean = (saved: Notice) => {
    const fileIds = saved.files.map((f) => f.id);
    loadedRef.current = saved.id + ":" + saved.version;
    reset({
      title: saved.title,
      body: saved.body,
      category: saved.category,
      audience: saved.audience,
      blockIds: saved.blockIds,
    });
    setKeptFileIds(fileIds);
    setBaselineFileIds(fileIds);
    setNewFiles([]);
  };

  const handleFormError = (err: unknown) => {
    if (err instanceof ApiError) {
      if (err.code === "VERSION_CONFLICT" && notice) {
        setServerError(
          "This notice changed elsewhere. The latest version is loading — review it and try again.",
        );
        queryClient.invalidateQueries({ queryKey: queryKeys.notices.detail(notice.id) });
        return;
      }
      const { mapped, fileMessages } = mapServerFields(err, setError);
      if (fileMessages.length > 0) setFileError(fileMessages.join(" "));
      if (err.fields.length > 0) setSummaryItems(toErrorSummaryItems(err.fields));
      if (mapped === 0 && fileMessages.length === 0) setServerError(err.message);
      return;
    }
    setServerError("An unexpected error occurred. Please try again.");
  };

  const saveCurrent = async (input: NoticeFormValues): Promise<Notice> => {
    const files = newFiles.map((f) => f.file);
    if (notice) {
      return updateMutation.mutateAsync({
        id: notice.id,
        input,
        files,
        version: notice.version,
        keepFileIds: keptFileIds,
      });
    }
    return createMutation.mutateAsync({ input, files, idempotencyKey: crypto.randomUUID() });
  };

  const onSave = async (formValues: NoticeFormValues) => {
    setServerError(null);
    setFileError(null);
    setSummaryItems([]);
    try {
      const saved = await saveCurrent(formValues);
      announce(notice ? "Changes saved." : "Draft saved.");
      markClean(saved);
      setPendingNav("/notices/" + saved.id);
    } catch (err) {
      handleFormError(err);
    }
  };

  const onConfirmPublish = async () => {
    setServerError(null);
    try {
      let current = notice;
      if (!current || dirty) {
        current = await saveCurrent(getValues());
      }
      const published = await publishMutation.mutateAsync({
        id: current.id,
        version: current.version,
      });
      announce("Notice published.");
      markClean(published);
      setPublishOpen(false);
      setPendingNav("/notices/" + published.id);
    } catch (err) {
      setPublishOpen(false);
      handleFormError(err);
    }
  };

  const pending =
    isSubmitting ||
    createMutation.isPending ||
    updateMutation.isPending ||
    publishMutation.isPending;
  const maxNewFiles = MAX_NOTICE_FILES - keptFileIds.length;
  const selectedBlockNames = blockIds.map(
    (id) => blocks?.find((b) => b.id === id)?.name ?? id.slice(0, 8),
  );
  const blockCountLabel =
    blockIds.length + " block" + (blockIds.length === 1 ? "" : "s") + " selected";
  const audienceDescription =
    audience === "all"
      ? "All residents will see this notice in their feed."
      : "Residents of the " +
        blockCountLabel +
        " (" +
        selectedBlockNames.join(", ") +
        ") will see this notice.";

  return (
    <div className={styles.section}>
      {summaryItems.length > 0 ? (
        <ErrorSummary errors={summaryItems} title="Please fix the following" />
      ) : null}
      {serverError ? (
        <InlineNotice tone="danger" title="Could not save notice">
          {serverError}
        </InlineNotice>
      ) : null}
      {notice?.publishedAt ? (
        <InlineNotice tone="warning" title="Editing a published notice">
          Saving changes notifies the audience again — residents who already read this notice will
          see it as unread.
        </InlineNotice>
      ) : null}

      <form className={styles.form} onSubmit={handleSubmit(onSave)} noValidate>
        <FormField label="Title" error={errors.title?.message} htmlFor="notice-title">
          <input
            id="notice-title"
            type="text"
            className="input"
            {...register("title")}
            aria-invalid={!!errors.title}
          />
        </FormField>

        <FormField label="Category" error={errors.category?.message} htmlFor="notice-category">
          <select
            id="notice-category"
            className="select"
            {...register("category")}
            aria-invalid={!!errors.category}
          >
            {NOTICE_TOPICS.map((topic) => (
              <option key={topic} value={topic}>
                {NOTICE_TOPIC_LABELS[topic]}
              </option>
            ))}
          </select>
        </FormField>

        <FormField
          label="Body"
          error={errors.body?.message}
          htmlFor="notice-body"
          hint={(values.body ?? "").length + " / " + LIMITS.noticeBodyMax + " characters"}
        >
          <textarea
            id="notice-body"
            className="textarea"
            rows={8}
            {...register("body")}
            aria-invalid={!!errors.body}
          />
        </FormField>

        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Audience</legend>
          <div className={styles.radioRow}>
            <label className={styles.radioOption}>
              <input type="radio" value="all" {...register("audience")} />
              All residents
            </label>
            <label className={styles.radioOption}>
              <input type="radio" value="blocks" {...register("audience")} />
              Selected blocks
            </label>
          </div>
          {errors.audience?.message ? (
            <p className="field-error" role="alert">
              {errors.audience.message}
            </p>
          ) : null}
          {audience === "blocks" ? (
            <div className={styles.section}>
              {blocksQuery.isLoading ? <p className={styles.counter}>Loading blocks…</p> : null}
              {blocksQuery.isError ? (
                <InlineNotice tone="danger" title="Could not load blocks">
                  {blocksQuery.error instanceof Error
                    ? blocksQuery.error.message
                    : "Please try again."}
                </InlineNotice>
              ) : null}
              <div className={styles.blockGrid}>
                {(blocks ?? []).map((block) => (
                  <label key={block.id} className={styles.blockOption}>
                    <input
                      type="checkbox"
                      checked={blockIds.includes(block.id)}
                      onChange={() => toggleBlock(block.id)}
                    />
                    {block.name}
                  </label>
                ))}
              </div>
              <p className={styles.counter}>{blockCountLabel}</p>
              {errors.blockIds?.message ? (
                <p className="field-error" role="alert">
                  {errors.blockIds.message}
                </p>
              ) : null}
            </div>
          ) : null}
        </fieldset>

        {notice && notice.files.length > 0 ? (
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>Current attachments</legend>
            <ul className={styles.attachmentList}>
              {notice.files.map((file) => {
                const kept = keptFileIds.includes(file.id);
                return (
                  <li key={file.id} className={styles.attachmentItem}>
                    <span className={kept ? styles.titleText : styles.fileMeta}>
                      {file.filename}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() =>
                        setKeptFileIds((prev) =>
                          kept ? prev.filter((id) => id !== file.id) : [...prev, file.id],
                        )
                      }
                    >
                      {kept ? "Remove" : "Keep"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        ) : null}

        {maxNewFiles > 0 ? (
          <FilePicker
            accept="image/jpeg,image/png,application/pdf"
            maxFiles={maxNewFiles}
            files={newFiles}
            onChange={setNewFiles}
            error={fileError ?? undefined}
            label="Add attachments"
            hint={"JPEG, PNG or PDF — up to " + MAX_NOTICE_FILES + " per notice, 5 MiB each."}
          />
        ) : (
          <InlineNotice tone="info" title="Attachment limit reached">
            A notice can have up to {MAX_NOTICE_FILES} attachments. Remove an existing one to add
            another.
          </InlineNotice>
        )}

        <div className={styles.previewCard}>
          <h2 className={styles.sectionTitle}>Preview</h2>
          <span className={styles.badgeRow}>
            <NoticeTopicBadge topic={values.category} />
            {values.category === "emergency" ? <EmergencyFlag /> : null}
          </span>
          <p className={styles.previewTitle}>{values.title || "Untitled notice"}</p>
          <p className={styles.previewBody}>{values.body || "The notice body will appear here."}</p>
          <p className={styles.counter}>
            Audience: {audience === "all" ? "All residents" : blockCountLabel}
          </p>
        </div>

        <div className={styles.actions}>
          <Button type="submit" variant="secondary" loading={pending} disabled={pending}>
            <Save size={16} aria-hidden="true" />
            {notice ? "Save changes" : "Save draft"}
          </Button>
          {!notice?.publishedAt ? (
            <Button
              type="button"
              variant="primary"
              onClick={handleSubmit(() => setPublishOpen(true))}
              disabled={pending}
            >
              <Send size={16} aria-hidden="true" />
              Review & publish
            </Button>
          ) : null}
        </div>
      </form>

      <ConfirmDialog
        open={publishOpen}
        onOpenChange={(open) => !open && setPublishOpen(false)}
        title="Publish this notice?"
        description={audienceDescription + " Publishing makes it visible in the feed immediately."}
        confirmLabel="Publish"
        tone="primary"
        pending={pending}
        onConfirm={onConfirmPublish}
      />

      {blocker.state === "blocked" ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && blocker.reset()}
          title="Discard unsaved changes?"
          description="Your edits to this notice have not been saved. Leaving now will lose them."
          confirmLabel="Discard changes"
          tone="danger"
          onConfirm={() => blocker.proceed()}
        />
      ) : null}
    </div>
  );
}
