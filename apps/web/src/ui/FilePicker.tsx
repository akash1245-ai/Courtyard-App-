import { MAX_FILE_BYTES } from "@courtyard/contracts";
import { FileText, UploadCloud, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import styles from "./FilePicker.module.css";

export interface FilePickerFile {
  file: File;
  previewUrl: string;
}

export interface FilePickerProps {
  /** Accepted MIME types, e.g. "image/jpeg,image/png,application/pdf". */
  accept?: string;
  /** Maximum number of files. */
  maxFiles?: number;
  /** Maximum bytes per file (default 5 MiB per contract). */
  maxBytes?: number;
  files: FilePickerFile[];
  onChange: (files: FilePickerFile[]) => void;
  error?: string;
  hint?: string;
  label?: string;
  disabled?: boolean;
}

const IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export function FilePicker({
  accept,
  maxFiles = 1,
  maxBytes = MAX_FILE_BYTES,
  files,
  onChange,
  error,
  hint,
  label = "Attach files",
  disabled,
}: FilePickerProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState<string | undefined>(undefined);

  // Revoke object URLs on unmount.
  // biome-ignore lint/correctness/useExhaustiveDependencies: cleanup must not run whenever files change
  useEffect(() => {
    return () => {
      for (const f of files) URL.revokeObjectURL(f.previewUrl);
    };
  }, []);

  const addFiles = useCallback(
    (incoming: FileList | null) => {
      if (!incoming || incoming.length === 0) return;
      setLocalError(undefined);

      const remaining = maxFiles - files.length;
      if (remaining <= 0) {
        setLocalError(
          "You can attach at most " + maxFiles + " file" + (maxFiles === 1 ? "" : "s") + ".",
        );
        return;
      }

      const accepted: FilePickerFile[] = [];
      for (const file of Array.from(incoming).slice(0, remaining)) {
        if (file.size > maxBytes) {
          setLocalError(
            "'" +
              file.name +
              "' is too large. Maximum size is " +
              Math.round(maxBytes / (1024 * 1024)) +
              " MiB.",
          );
          continue;
        }
        if (file.size === 0) {
          setLocalError("'" + file.name + "' is empty.");
          continue;
        }
        accepted.push({ file, previewUrl: URL.createObjectURL(file) });
      }

      if (accepted.length > 0) onChange([...files, ...accepted]);
      if (inputRef.current) inputRef.current.value = "";
    },
    [files, maxFiles, maxBytes, onChange],
  );

  const removeFile = useCallback(
    (index: number) => {
      const target = files[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      onChange(files.filter((_, i) => i !== index));
      setLocalError(undefined);
    },
    [files, onChange],
  );

  const displayError = error ?? localError;
  const maxMiB = Math.round(maxBytes / (1024 * 1024));

  return (
    <div className={styles.picker}>
      {/* biome-ignore lint/a11y/useSemanticElements: native button cannot contain the input and paragraphs */}
      <div
        className={styles.dropzone}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-disabled={disabled || undefined}
      >
        <UploadCloud className={styles.dropzoneIcon} size={28} aria-hidden="true" />
        <p className={styles.dropzoneText}>
          <span className={styles.dropzoneLabel}>Choose {maxFiles === 1 ? "a file" : "files"}</span>{" "}
          or drag and drop
        </p>
        <p className={styles.dropzoneText}>
          {hint ??
            "Up to " +
              maxFiles +
              " file" +
              (maxFiles === 1 ? "" : "s") +
              ", max " +
              maxMiB +
              " MiB each."}
        </p>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          className={styles.dropzoneInput}
          accept={accept}
          multiple={maxFiles > 1}
          disabled={disabled}
          onChange={(e) => addFiles(e.target.files)}
          tabIndex={-1}
          aria-hidden="true"
        />
      </div>

      {files.length > 0 ? (
        <ul className={styles.previews}>
          {files.map((f, i) => {
            const isImage = IMAGE_MIMES.has(f.file.type);
            return (
              <li key={f.previewUrl} className={styles.previewItem}>
                {isImage ? (
                  <img className={styles.thumbnail} src={f.previewUrl} alt="" />
                ) : (
                  <span className={styles.fileIcon}>
                    <FileText size={28} aria-hidden="true" />
                  </span>
                )}
                <span className={styles.fileName} title={f.file.name}>
                  {f.file.name}
                </span>
                <button
                  type="button"
                  className={styles.removeBtn}
                  onClick={() => removeFile(i)}
                  aria-label={"Remove " + f.file.name}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {displayError ? (
        <p className={styles.error} role="alert">
          {displayError}
        </p>
      ) : null}
    </div>
  );
}
