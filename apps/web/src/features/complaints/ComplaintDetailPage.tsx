import { COMPLAINT_CATEGORY_LABELS, COMPLAINT_STATE_LABELS } from "@courtyard/contracts";
import { ArrowLeft, Download } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ApiError, downloadFile, saveBlob } from "@/shared/api/client";
import { useAuth } from "@/shared/auth/AuthProvider";
import { formatDateTime, shortId } from "@/shared/format";
import { useSocietyTimezone } from "@/shared/society";
import { Button } from "@/ui/Button";
import { ErrorPanel } from "@/ui/ErrorPanel";
import { InlineNotice } from "@/ui/InlineNotice";
import { useAnnouncer } from "@/ui/LiveRegion";
import { LoadingSkeleton } from "@/ui/LoadingSkeleton";
import { PageHeading } from "@/ui/PageHeading";
import { PermissionDenied } from "@/ui/PermissionDenied";
import { SectionCard } from "@/ui/SectionCard";
import { type StepItem, Stepper } from "@/ui/Stepper";
import { Timeline, type TimelineItem } from "@/ui/Timeline";
import { AdminComplaintActions } from "./AdminComplaintActions";
import styles from "./complaints.module.css";
import { ComplaintPriorityBadge, ComplaintStatusBadge } from "./components";
import { useComplaint } from "./hooks";
import { ResidentFeedback } from "./ResidentFeedback";
import type { ComplaintFile, ComplaintState } from "./types";
import { complaintUpdateKind, complaintUpdateTone, formatFileSize } from "./utils";

const STATUS_STEPS: ComplaintState[] = ["open", "assigned", "in_progress", "resolved", "closed"];

export function ComplaintDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { session } = useAuth();
  const role = session?.user.role;
  const isSecurity = role === "security";
  const tz = useSocietyTimezone();
  const location = useLocation();
  const { announce } = useAnnouncer();
  const complaintQuery = useComplaint(id, { poll: true, enabled: !isSecurity });
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  if (isSecurity) return <PermissionDenied homePath="/gate" />;

  if (complaintQuery.isLoading) {
    return (
      <div className={styles.page}>
        <LoadingSkeleton rows={1} heading />
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  const complaint = complaintQuery.data;
  if (complaintQuery.error || !complaint) {
    return (
      <div className={styles.page}>
        <ErrorPanel
          title="Could not load complaint"
          message={
            complaintQuery.error instanceof Error
              ? complaintQuery.error.message
              : "Complaint not found."
          }
          requestId={
            complaintQuery.error instanceof ApiError ? complaintQuery.error.requestId : undefined
          }
          onRetry={id ? () => void complaintQuery.refetch() : undefined}
        />
        <Link to="/complaints" className={styles.backLink}>
          <Button variant="ghost" type="button">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to complaints
          </Button>
        </Link>
      </div>
    );
  }

  const backPath = "/complaints" + location.search;
  const refetch = () => void complaintQuery.refetch();
  const currentStatusIndex = STATUS_STEPS.indexOf(complaint.status);
  const steps: StepItem[] = STATUS_STEPS.map((status, index) => ({
    id: status,
    label: COMPLAINT_STATE_LABELS[status],
    meta: index === currentStatusIndex ? formatDateTime(complaint.updatedAt, tz) : undefined,
    state:
      index < currentStatusIndex ? "done" : index === currentStatusIndex ? "current" : "upcoming",
  }));
  const timelineItems: TimelineItem[] = complaint.updates.map((update) => ({
    id: update.id,
    kind: complaintUpdateKind(update.kind),
    tone: complaintUpdateTone(update.kind),
    actorName: update.actorName,
    timestamp: update.createdAt,
    body: update.body,
  }));

  const handleDownload = async (file: ComplaintFile) => {
    setDownloadError(null);
    setDownloadingId(file.id);
    try {
      const downloaded = await downloadFile(file.id);
      const filename = downloaded.filename === "download" ? file.filename : downloaded.filename;
      saveBlob(downloaded.blob, filename);
      announce(file.filename + " downloaded.");
    } catch (error) {
      setDownloadError(
        error instanceof Error ? error.message : "The download failed. Please try again.",
      );
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className={styles.page}>
      <Link to={backPath} className={styles.backLink}>
        <Button variant="ghost" type="button">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to complaints
        </Button>
      </Link>

      <PageHeading
        title={COMPLAINT_CATEGORY_LABELS[complaint.category] + " complaint"}
        description={
          "Report #" + shortId(complaint.id) + " · " + formatDateTime(complaint.createdAt, tz)
        }
        actions={
          <div className={styles.badgeList}>
            <ComplaintStatusBadge status={complaint.status} />
            <ComplaintPriorityBadge priority={complaint.priority} />
          </div>
        }
      />

      {downloadError ? (
        <InlineNotice tone="danger" title="Could not download the attachment">
          {downloadError}
        </InlineNotice>
      ) : null}

      <div className={styles.detailColumns}>
        <div className={styles.detailMain}>
          <SectionCard>
            <div className={styles.section}>
              <h2 className={styles.sectionTitle}>Reported issue</h2>
              <p className={styles.descriptionText}>{complaint.description}</p>
              <div className={styles.detailGrid}>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>Reference</span>
                  <span className={styles.detailValue}>#{shortId(complaint.id)}</span>
                </div>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>Category</span>
                  <span className={styles.detailValue}>
                    {COMPLAINT_CATEGORY_LABELS[complaint.category]}
                  </span>
                </div>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>Reported</span>
                  <span className={styles.detailValue}>
                    {formatDateTime(complaint.createdAt, tz)}
                  </span>
                </div>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>Last updated</span>
                  <span className={styles.detailValue}>
                    {formatDateTime(complaint.updatedAt, tz)}
                  </span>
                </div>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>Assignee</span>
                  <span className={styles.detailValue}>{complaint.assignee ?? "Unassigned"}</span>
                </div>
                {role === "admin" ? (
                  <div className={styles.detailItem}>
                    <span className={styles.detailLabel}>Flat</span>
                    <span className={styles.detailValue}>{shortId(complaint.flatId)}</span>
                  </div>
                ) : null}
              </div>
            </div>
          </SectionCard>

          {complaint.resolution ? (
            <SectionCard>
              <div className={styles.section}>
                <h2 className={styles.sectionTitle}>Resolution</h2>
                <p className={styles.resolutionText}>{complaint.resolution}</p>
              </div>
            </SectionCard>
          ) : null}

          <SectionCard>
            <div className={styles.section}>
              <h2 className={styles.sectionTitle}>Attachments</h2>
              {complaint.files.length > 0 ? (
                <ul className={styles.attachmentList}>
                  {complaint.files.map((file) => (
                    <li key={file.id} className={styles.attachmentItem}>
                      <div className={styles.attachmentInfo}>
                        <span className={styles.attachmentName}>{file.filename}</span>
                        <span className={styles.attachmentMeta}>
                          {formatFileSize(file.size)} · {file.mime}
                        </span>
                      </div>
                      <div className={styles.actions}>
                        <Button
                          type="button"
                          variant="secondary"
                          loading={downloadingId === file.id}
                          disabled={downloadingId !== null}
                          onClick={() => void handleDownload(file)}
                        >
                          <Download size={16} aria-hidden="true" />
                          Download
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.metaText}>No photo was attached to this report.</p>
              )}
            </div>
          </SectionCard>

          <SectionCard>
            <div className={styles.section}>
              <h2 className={styles.sectionTitle}>Activity</h2>
              {timelineItems.length > 0 ? (
                <Timeline
                  items={timelineItems}
                  ariaLabel="Complaint activity"
                  formatTime={(iso) => formatDateTime(iso, tz)}
                />
              ) : (
                <p className={styles.metaText}>No updates yet.</p>
              )}
            </div>
          </SectionCard>
        </div>

        <div className={styles.detailSide}>
          <SectionCard>
            <div className={styles.section}>
              <h2 className={styles.sectionTitle}>Progress</h2>
              <Stepper steps={steps} ariaLabel="Complaint progress" />
            </div>
          </SectionCard>

          {role === "admin" ? (
            <AdminComplaintActions complaint={complaint} onRefetch={refetch} />
          ) : null}

          {role === "resident" ? (
            <ResidentFeedback
              complaint={complaint}
              isAuthor={session?.user.id === complaint.authorId}
              onRefetch={refetch}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
