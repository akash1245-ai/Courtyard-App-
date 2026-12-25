import { ArrowLeft, Check, PencilLine } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError } from "@/shared/api/client";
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
import { AttachmentList, EmergencyFlag, NoticeStateBadges, NoticeTopicBadge } from "./components";
import { useBlocks, useMarkNoticeRead, useNotice } from "./hooks";
import styles from "./notices.module.css";
import { audienceLabel, isDraft, isEmergency, topicLabel } from "./utils";

export function NoticeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { session } = useAuth();
  const role = session?.user.role;
  const tz = useSocietyTimezone();
  const { announce } = useAnnouncer();

  const { data: notice, isLoading, error, refetch } = useNotice(id);
  const blocksQuery = useBlocks();
  const markRead = useMarkNoticeRead();

  const [actionError, setActionError] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className={styles.page}>
        <LoadingSkeleton rows={1} heading />
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (error || !notice) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <div className={styles.page}>
        <ErrorPanel
          title="Could not load notice"
          message={
            notFound
              ? "This notice is not available or you don't have access to it."
              : error instanceof Error
                ? error.message
                : "An error occurred."
          }
          onRetry={() => refetch()}
        />
        <Link to="/notices">
          <Button variant="ghost">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to notices
          </Button>
        </Link>
      </div>
    );
  }

  if (role === "security") {
    return <PermissionDenied homePath="/gate" />;
  }

  const isAdmin = role === "admin";
  const isResident = role === "resident";
  const draft = isDraft(notice);
  const blocks = blocksQuery.data?.items;

  const handleMarkRead = async () => {
    setActionError(null);
    try {
      await markRead.mutateAsync({ id: notice.id, version: notice.version });
      announce("Marked as read.");
    } catch (err) {
      if (err instanceof ApiError && err.code === "VERSION_CONFLICT") {
        setActionError("This notice was updated by the admin. Refreshing the latest version.");
        refetch();
      } else {
        setActionError(
          err instanceof Error ? err.message : "Could not mark as read. Please try again.",
        );
      }
    }
  };

  const headingBadges = (
    <span className={styles.badgeRow}>
      {isEmergency(notice) ? <EmergencyFlag /> : null}
      <NoticeStateBadges notice={notice} />
    </span>
  );

  return (
    <div className={styles.page}>
      <Link to="/notices">
        <Button variant="ghost">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to notices
        </Button>
      </Link>

      <PageHeading
        title={notice.title}
        description={
          topicLabel(notice.category) +
          " · " +
          formatDateTime(notice.publishedAt ?? notice.createdAt, tz)
        }
        actions={headingBadges}
      />

      {isEmergency(notice) ? (
        <InlineNotice tone="danger" title="Emergency notice">
          This notice is marked as an emergency. Please read it carefully.
        </InlineNotice>
      ) : null}

      {isAdmin && draft ? (
        <InlineNotice tone="warning" title="Draft">
          This notice is not visible to residents yet. Review the audience and publish it from the
          editor.
        </InlineNotice>
      ) : null}

      {actionError ? (
        <InlineNotice tone="danger" title="Action failed">
          {actionError}
        </InlineNotice>
      ) : null}

      <SectionCard>
        <div className={styles.detailGrid}>
          <div className={styles.detailItem}>
            <span className={styles.detailLabel}>Category</span>
            <span className={styles.detailValue}>
              <NoticeTopicBadge topic={notice.category} />
            </span>
          </div>
          <div className={styles.detailItem}>
            <span className={styles.detailLabel}>Audience</span>
            <span className={styles.detailValue}>{audienceLabel(notice, blocks)}</span>
          </div>
          <div className={styles.detailItem}>
            <span className={styles.detailLabel}>{draft ? "Created" : "Published"}</span>
            <span className={styles.detailValue}>
              {formatDateTime(notice.publishedAt ?? notice.createdAt, tz)}
            </span>
          </div>
          <div className={styles.detailItem}>
            <span className={styles.detailLabel}>Reference</span>
            <span className={styles.detailValue}>#{shortId(notice.id)}</span>
          </div>
        </div>

        <div className={styles.actions}>
          {isResident && notice.read === false ? (
            <Button
              variant="primary"
              onClick={handleMarkRead}
              loading={markRead.isPending}
              disabled={markRead.isPending}
            >
              <Check size={16} aria-hidden="true" />
              Mark as read
            </Button>
          ) : null}
          {isAdmin ? (
            <Link to={"/notices/" + notice.id + "/edit"}>
              <Button variant={draft ? "primary" : "secondary"}>
                <PencilLine size={16} aria-hidden="true" />
                {draft ? "Review & publish" : "Edit notice"}
              </Button>
            </Link>
          ) : null}
        </div>
      </SectionCard>

      <SectionCard>
        <h2 className={styles.sectionTitle}>Notice</h2>
        <p className={styles.body}>{notice.body}</p>
      </SectionCard>

      {notice.files.length > 0 ? (
        <SectionCard>
          <AttachmentList files={notice.files} />
        </SectionCard>
      ) : null}
    </div>
  );
}
