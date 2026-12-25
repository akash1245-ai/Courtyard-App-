import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { ApiError } from "@/shared/api/client";
import { Button } from "@/ui/Button";
import { ErrorPanel } from "@/ui/ErrorPanel";
import { LoadingSkeleton } from "@/ui/LoadingSkeleton";
import { PageHeading } from "@/ui/PageHeading";
import { SectionCard } from "@/ui/SectionCard";
import { useNotice } from "./hooks";
import { NoticeForm } from "./NoticeForm";
import styles from "./notices.module.css";

export function EditNoticePage() {
  const { id } = useParams<{ id: string }>();
  const { data: notice, isLoading, error, refetch } = useNotice(id);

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
              ? "This notice is not available."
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

  return (
    <div className={styles.page}>
      <Link to={"/notices/" + notice.id}>
        <Button variant="ghost">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to notice
        </Button>
      </Link>
      <PageHeading
        title={notice.publishedAt ? "Edit notice" : "Edit draft"}
        description={
          notice.publishedAt
            ? "Changes go live as soon as you save."
            : "Review the audience, then publish when ready."
        }
      />
      <SectionCard>
        <NoticeForm notice={notice} />
      </SectionCard>
    </div>
  );
}
