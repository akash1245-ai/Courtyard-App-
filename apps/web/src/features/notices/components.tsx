import { AlertTriangle, Check, Download, FileText } from "lucide-react";
import { useState } from "react";
import { downloadFile, saveBlob } from "@/shared/api/client";
import { Button } from "@/ui/Button";
import { InlineNotice } from "@/ui/InlineNotice";
import { StatusBadge } from "@/ui/StatusBadge";
import styles from "./notices.module.css";
import type { Notice, NoticeFile, NoticeTopic } from "./types";
import { formatFileSize, isDraft, isEmergency, isUnread, topicLabel, topicTone } from "./utils";

/** Category badge — emergency gets a danger tone with an icon. */
export function NoticeTopicBadge({ topic }: { topic: NoticeTopic }) {
  return (
    <StatusBadge
      tone={topicTone(topic)}
      icon={topic === "emergency" ? <AlertTriangle size={12} aria-hidden="true" /> : undefined}
    >
      {topicLabel(topic)}
    </StatusBadge>
  );
}

/** State badges for a notice: draft status and resident read receipts. */
export function NoticeStateBadges({ notice }: { notice: Notice }) {
  return (
    <>
      {isDraft(notice) ? <StatusBadge tone="pending">Draft</StatusBadge> : null}
      {isUnread(notice) ? <StatusBadge tone="info">Unread</StatusBadge> : null}
      {notice.read === true ? (
        <StatusBadge tone="success" icon={<Check size={12} aria-hidden="true" />}>
          Read
        </StatusBadge>
      ) : null}
    </>
  );
}

/** Emergency marker shown next to the title — icon and text, never colour alone. */
export function EmergencyFlag() {
  return (
    <StatusBadge tone="danger" icon={<AlertTriangle size={12} aria-hidden="true" />}>
      Emergency
    </StatusBadge>
  );
}

/** Primary list cell: badges above the notice title. */
export function NoticeTitleCell({ notice }: { notice: Notice }) {
  return (
    <div className={styles.titleCell}>
      <span className={styles.badgeRow}>
        {isEmergency(notice) ? <EmergencyFlag /> : null}
        <NoticeStateBadges notice={notice} />
      </span>
      <span className={styles.titleText}>{notice.title}</span>
    </div>
  );
}

/** Attachment list with authenticated downloads via GET /files/{id}. */
export function AttachmentList({ files }: { files: NoticeFile[] }) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (files.length === 0) return null;

  const download = async (file: NoticeFile) => {
    setPendingId(file.id);
    setError(null);
    try {
      const { blob, filename } = await downloadFile(file.id);
      saveBlob(blob, filename || file.filename);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The download failed. Please try again.");
    } finally {
      setPendingId(null);
    }
  };

  return (
    <div className={styles.section}>
      <h2 className={styles.sectionTitle}>Attachments</h2>
      <ul className={styles.attachmentList}>
        {files.map((file) => (
          <li key={file.id} className={styles.attachmentItem}>
            <FileText size={18} aria-hidden="true" />
            <Button
              variant="secondary"
              onClick={() => download(file)}
              loading={pendingId === file.id}
              disabled={pendingId !== null && pendingId !== file.id}
            >
              <Download size={16} aria-hidden="true" />
              {file.filename}
            </Button>
            <span className={styles.fileMeta}>{formatFileSize(file.size)}</span>
          </li>
        ))}
      </ul>
      {error ? (
        <InlineNotice tone="danger" title="Download failed">
          {error}
        </InlineNotice>
      ) : null}
    </div>
  );
}
