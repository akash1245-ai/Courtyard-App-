import { ArrowLeft, Check, LogIn, LogOut, X } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError } from "@/shared/api/client";
import { useAuth } from "@/shared/auth/AuthProvider";
import { formatDateTime, maskMobile, shortId } from "@/shared/format";
import { useSocietyTimezone } from "@/shared/society";
import { Button } from "@/ui/Button";
import { ConfirmDialog } from "@/ui/ConfirmDialog";
import { ErrorPanel } from "@/ui/ErrorPanel";
import { InlineNotice } from "@/ui/InlineNotice";
import { useAnnouncer } from "@/ui/LiveRegion";
import { LoadingSkeleton } from "@/ui/LoadingSkeleton";
import { PageHeading } from "@/ui/PageHeading";
import { SectionCard } from "@/ui/SectionCard";
import { Timeline, type TimelineItem } from "@/ui/Timeline";
import { VisitStatusBadge } from "./components";
import { useApproveVisit, useEnterVisit, useExitVisit, useRejectVisit, useVisit } from "./hooks";
import { canDecide, canEnter, canExit, visitSourceLabel } from "./utils";
import styles from "./visits.module.css";

type ConfirmAction = "approve" | "reject" | "enter" | "exit" | null;

export function VisitDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { session } = useAuth();
  const role = session?.user.role;
  const tz = useSocietyTimezone();
  const { announce } = useAnnouncer();

  const { data: visit, isLoading, error, refetch } = useVisit(id, { poll: true });

  const approveMutation = useApproveVisit();
  const rejectMutation = useRejectVisit();
  const enterMutation = useEnterVisit();
  const exitMutation = useExitVisit();

  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className={styles.page}>
        <LoadingSkeleton rows={1} heading />
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (error || !visit) {
    return (
      <div className={styles.page}>
        <ErrorPanel
          title="Could not load visit"
          message={error instanceof Error ? error.message : "Visit not found."}
          onRetry={() => refetch()}
        />
        <Link to="/visits">
          <Button variant="ghost">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to visits
          </Button>
        </Link>
      </div>
    );
  }

  const isResident = role === "resident";
  const isSecurity = role === "security";
  const showDecide = isResident && canDecide(visit);
  const showEnter = isSecurity && canEnter(visit);
  const showExit = isSecurity && canExit(visit);

  const handleConfirm = async () => {
    setActionError(null);
    try {
      switch (confirmAction) {
        case "approve":
          await approveMutation.mutateAsync({ id: visit.id, version: visit.version });
          announce("Visit approved.");
          break;
        case "reject":
          await rejectMutation.mutateAsync({ id: visit.id, version: visit.version });
          announce("Visit rejected.");
          break;
        case "enter":
          await enterMutation.mutateAsync({ id: visit.id, version: visit.version });
          announce("Entry confirmed.");
          break;
        case "exit":
          await exitMutation.mutateAsync({ id: visit.id, version: visit.version });
          announce("Exit recorded.");
          break;
      }
      setConfirmAction(null);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "VERSION_CONFLICT") {
          setActionError("This visit was updated by someone else. Refreshing...");
          refetch();
        } else if (err.code === "VISIT_EXPIRED") {
          setActionError("This visit has expired and can no longer be actioned.");
        } else if (err.code === "VISIT_NOT_YET_VALID") {
          setActionError("This visit is not yet valid for entry.");
        } else if (err.code === "INVALID_TRANSITION") {
          setActionError("This action is not allowed for the current status.");
        } else {
          setActionError(err.message);
        }
      } else {
        setActionError("An unexpected error occurred.");
      }
      setConfirmAction(null);
    }
  };

  const timelineItems: TimelineItem[] = [
    {
      id: "created",
      kind: "REQUESTED",
      tone: "info",
      body: "Visit requested via " + visitSourceLabel(visit.source).toLowerCase(),
      actorName: visit.visitorName,
      timestamp: visit.createdAt,
    },
  ];
  if (visit.decidedAt) {
    timelineItems.push({
      id: "decided",
      kind: visit.status === "rejected" ? "REJECTED" : "APPROVED",
      tone: visit.status === "rejected" ? "danger" : "success",
      body:
        visit.status === "rejected"
          ? "Request declined by resident"
          : "Request approved by resident",
      actorName: "Resident",
      timestamp: visit.decidedAt,
    });
  }
  if (visit.enteredAt) {
    timelineItems.push({
      id: "entered",
      kind: "ENTRY",
      tone: "success",
      body: "Entry confirmed at gate",
      actorName: "Security",
      timestamp: visit.enteredAt,
    });
  }
  if (visit.exitedAt) {
    timelineItems.push({
      id: "exited",
      kind: "EXIT",
      tone: "neutral",
      body: "Exit recorded at gate",
      actorName: "Security",
      timestamp: visit.exitedAt,
    });
  }

  const confirmConfig = {
    approve: {
      title: "Approve this visit?",
      description:
        "The visitor will be expected at the gate. Security can confirm entry within the validity window.",
      confirmLabel: "Approve",
      tone: "primary" as const,
    },
    reject: {
      title: "Reject this visit?",
      description: "The visitor will not be admitted. This cannot be undone.",
      confirmLabel: "Reject",
      tone: "danger" as const,
    },
    enter: {
      title: "Confirm entry?",
      description: "Verify the visitor's identity before confirming. This records the entry time.",
      confirmLabel: "Confirm entry",
      tone: "primary" as const,
    },
    exit: {
      title: "Record exit?",
      description: "This records that the visitor has left the society.",
      confirmLabel: "Record exit",
      tone: "primary" as const,
    },
  };

  const pendingMutation =
    approveMutation.isPending ||
    rejectMutation.isPending ||
    enterMutation.isPending ||
    exitMutation.isPending;

  const currentConfig = confirmAction ? confirmConfig[confirmAction] : null;

  return (
    <div className={styles.page}>
      <Link to={isSecurity ? "/gate" : "/visits"}>
        <Button variant="ghost">
          <ArrowLeft size={16} aria-hidden="true" />
          {isSecurity ? "Back to gate" : "Back to visits"}
        </Button>
      </Link>

      <PageHeading
        title={visit.visitorName}
        description={visit.purpose}
        actions={<VisitStatusBadge visit={visit} />}
      />

      {actionError ? (
        <InlineNotice tone="danger" title="Action failed">
          {actionError}
        </InlineNotice>
      ) : null}

      <SectionCard>
        <div className={styles.detailGrid}>
          <div className={styles.detailItem}>
            <span className={styles.detailLabel}>Mobile</span>
            <span className={styles.detailValue}>{maskMobile(visit.mobile)}</span>
          </div>
          <div className={styles.detailItem}>
            <span className={styles.detailLabel}>Source</span>
            <span className={styles.detailValue}>{visitSourceLabel(visit.source)}</span>
          </div>
          <div className={styles.detailItem}>
            <span className={styles.detailLabel}>Expected at</span>
            <span className={styles.detailValue}>{formatDateTime(visit.expectedAt, tz)}</span>
          </div>
          <div className={styles.detailItem}>
            <span className={styles.detailLabel}>Valid until</span>
            <span className={styles.detailValue}>{formatDateTime(visit.expiresAt, tz)}</span>
          </div>
          <div className={styles.detailItem}>
            <span className={styles.detailLabel}>Reference</span>
            <span className={styles.detailValue}>#{shortId(visit.id)}</span>
          </div>
          <div className={styles.detailItem}>
            <span className={styles.detailLabel}>Flat</span>
            <span className={styles.detailValue}>{visit.flatId.slice(0, 8)}</span>
          </div>
        </div>

        {showDecide || showEnter || showExit ? (
          <div className={styles.actions}>
            {showDecide ? (
              <>
                <Button
                  variant="primary"
                  onClick={() => setConfirmAction("approve")}
                  disabled={pendingMutation}
                >
                  <Check size={16} aria-hidden="true" />
                  Approve
                </Button>
                <Button
                  variant="danger"
                  onClick={() => setConfirmAction("reject")}
                  disabled={pendingMutation}
                >
                  <X size={16} aria-hidden="true" />
                  Reject
                </Button>
              </>
            ) : null}
            {showEnter ? (
              <Button
                variant="primary"
                onClick={() => setConfirmAction("enter")}
                disabled={pendingMutation}
              >
                <LogIn size={16} aria-hidden="true" />
                Confirm entry
              </Button>
            ) : null}
            {showExit ? (
              <Button
                variant="secondary"
                onClick={() => setConfirmAction("exit")}
                disabled={pendingMutation}
              >
                <LogOut size={16} aria-hidden="true" />
                Record exit
              </Button>
            ) : null}
          </div>
        ) : null}
      </SectionCard>

      <SectionCard>
        <h2 className={styles.sectionTitle}>Activity</h2>
        <Timeline items={timelineItems} formatTime={(iso) => formatDateTime(iso, tz)} />
      </SectionCard>

      {currentConfig ? (
        <ConfirmDialog
          open={!!confirmAction}
          onOpenChange={(open) => !open && setConfirmAction(null)}
          title={currentConfig.title}
          description={currentConfig.description}
          confirmLabel={currentConfig.confirmLabel}
          tone={currentConfig.tone}
          pending={pendingMutation}
          onConfirm={handleConfirm}
        />
      ) : null}
    </div>
  );
}
