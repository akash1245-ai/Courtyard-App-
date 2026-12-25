import {
  ArrowRight,
  Bell,
  CalendarClock,
  Check,
  ChevronRight,
  Clock,
  DoorOpen,
  MessageSquareWarning,
  Plus,
  Users,
  X,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { VisitStatusBadge } from "@/features/visits/components";
import { useApproveVisit, useRejectVisit, useVisits } from "@/features/visits/hooks";
import type { Visit } from "@/features/visits/types";
import { canDecide } from "@/features/visits/utils";
import { ApiError } from "@/shared/api/client";
import { useAuth } from "@/shared/auth/AuthProvider";
import { formatDateTime, formatRelative, greeting, maskMobile } from "@/shared/format";
import { POLL_GATE_MS } from "@/shared/polling";
import { useSocietyTimezone } from "@/shared/society";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/Button";
import { ConfirmDialog } from "@/ui/ConfirmDialog";
import { EmptyState } from "@/ui/EmptyState";
import { ErrorPanel } from "@/ui/ErrorPanel";
import { InlineNotice } from "@/ui/InlineNotice";
import { useAnnouncer } from "@/ui/LiveRegion";
import { LoadingSkeleton } from "@/ui/LoadingSkeleton";
import { SectionCard } from "@/ui/SectionCard";
import styles from "./home.module.css";

type ConfirmAction = { type: "approve" | "reject"; visit: Visit } | null;

function firstName(name: string): string {
  return name.split(/\s+/).filter(Boolean)[0] ?? name;
}

function formatToday(tz: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: tz,
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
    }).format(new Date());
  }
}

function PendingVisitCard({
  visit,
  onApprove,
  onReject,
  pending,
}: {
  visit: Visit;
  onApprove: (v: Visit) => void;
  onReject: (v: Visit) => void;
  pending: boolean;
}) {
  const tz = useSocietyTimezone();
  return (
    <div className={styles.pendingCard}>
      <div className={styles.pendingHeader}>
        <div className={styles.visitorIdentity}>
          <Avatar
            name={visit.visitorName}
            seed={visit.visitorName}
            size="md"
            shape="rounded"
            tone="pending"
          />
          <div>
            <p className={styles.pendingName}>{visit.visitorName}</p>
            <p className={styles.pendingPurpose}>{visit.purpose}</p>
          </div>
        </div>
        <VisitStatusBadge visit={visit} />
      </div>
      <div className={styles.pendingMeta}>
        <span className={styles.metaChip}>{maskMobile(visit.mobile)}</span>
        <span className={styles.metaChip}>
          <Clock size={13} aria-hidden="true" />
          Expected {formatRelative(visit.expectedAt, tz)}
        </span>
        <span className={styles.metaChip}>{visit.source === "invite" ? "Invite" : "Walk-in"}</span>
      </div>
      <div className={styles.pendingActions}>
        <Button variant="primary" onClick={() => onApprove(visit)} disabled={pending}>
          <Check size={16} aria-hidden="true" />
          Approve
        </Button>
        <Button variant="danger" onClick={() => onReject(visit)} disabled={pending}>
          <X size={16} aria-hidden="true" />
          Reject
        </Button>
        <Link to={"/visits/" + visit.id} className={styles.detailsLink}>
          Details
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

export function ResidentHome() {
  const { session } = useAuth();
  const tz = useSocietyTimezone();
  const { announce } = useAnnouncer();
  const name = session?.user.name ?? "";

  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const pendingQuery = useVisits(
    { status: "pending", limit: 20 },
    { poll: true, pollMs: POLL_GATE_MS },
  );
  const upcomingQuery = useVisits({ status: "approved", limit: 5 }, { poll: true });
  const insideQuery = useVisits({ status: "inside", limit: 5 }, { poll: true });

  const approveMutation = useApproveVisit();
  const rejectMutation = useRejectVisit();

  const pendingVisits = (pendingQuery.data?.items ?? []).filter(canDecide);
  const upcomingVisits = upcomingQuery.data?.items ?? [];
  const insideVisits = insideQuery.data?.items ?? [];

  const handleConfirm = async () => {
    if (!confirmAction) return;
    setActionError(null);
    const { type, visit } = confirmAction;
    try {
      if (type === "approve") {
        await approveMutation.mutateAsync({ id: visit.id, version: visit.version });
        announce("Visit approved for " + visit.visitorName + ".");
      } else {
        await rejectMutation.mutateAsync({ id: visit.id, version: visit.version });
        announce("Visit rejected for " + visit.visitorName + ".");
      }
      setConfirmAction(null);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "VERSION_CONFLICT") {
          setActionError("This visit was updated. Refreshing…");
          pendingQuery.refetch();
        } else {
          setActionError(err.message);
        }
      } else {
        setActionError("An unexpected error occurred.");
      }
      setConfirmAction(null);
    }
  };

  const pendingMutation = approveMutation.isPending || rejectMutation.isPending;

  return (
    <div className={styles.page}>
      {/* Flagship emerald hero banner */}
      <section className={styles.heroBanner} aria-label="Welcome summary">
        <div className={styles.heroPattern} aria-hidden="true" />
        <div className={styles.heroTopRow}>
          <div className={styles.heroText}>
            <div className={styles.heroEyebrowRow}>
              <span className={styles.heroEyebrow}>Resident</span>
              <span className={styles.heroDate}>{formatToday(tz)}</span>
            </div>
            <h1 className={styles.heroTitle}>{greeting(tz) + ", " + firstName(name)}</h1>
            <p className={styles.heroDescription}>
              Approve incoming guests, check who is inside, and stay on top of society updates.
            </p>
          </div>
          <div className={styles.heroActions}>
            <Link to="/visits/new" className={styles.heroPrimaryBtn}>
              <Plus size={17} aria-hidden="true" />
              Invite visitor
            </Link>
            <Link to="/complaints/new" className={styles.heroSecondaryBtn}>
              Report issue
            </Link>
          </div>
        </div>

        <div className={styles.heroStats}>
          <Link to="/visits?tab=pending" className={styles.heroStatLink}>
            <span className={styles.heroStatMeta}>
              <span className={styles.heroStatLabel}>Pending</span>
              <span className={styles.heroStatValue}>{pendingVisits.length}</span>
            </span>
            <span className={`${styles.heroStatDot} ${styles.dotPending}`} aria-hidden="true" />
          </Link>
          <Link to="/visits?tab=upcoming" className={styles.heroStatLink}>
            <span className={styles.heroStatMeta}>
              <span className={styles.heroStatLabel}>Upcoming</span>
              <span className={styles.heroStatValue}>{upcomingVisits.length}</span>
            </span>
            <span className={`${styles.heroStatDot} ${styles.dotNeutral}`} aria-hidden="true" />
          </Link>
          <Link to="/visits?tab=inside" className={styles.heroStatLink}>
            <span className={styles.heroStatMeta}>
              <span className={styles.heroStatLabel}>Inside now</span>
              <span className={styles.heroStatValue}>{insideVisits.length}</span>
            </span>
            <span className={`${styles.heroStatDot} ${styles.dotSuccess}`} aria-hidden="true" />
          </Link>
        </div>
      </section>

      {actionError ? (
        <InlineNotice tone="danger" title="Action failed">
          {actionError}
        </InlineNotice>
      ) : null}

      {/* Pending approvals — first viewport priority */}
      <SectionCard>
        <div className={styles.sectionHeader}>
          <div className={styles.sectionTitleGroup}>
            <span className={`${styles.sectionIcon} ${styles.sectionIconPending}`} aria-hidden="true">
              <Clock size={18} />
            </span>
            <h2 className={styles.sectionTitle}>Pending approvals</h2>
          </div>
          {pendingVisits.length > 0 ? (
            <span className={styles.countBadge}>
              <span className={styles.pulseDot} aria-hidden="true" />
              {pendingVisits.length}
            </span>
          ) : null}
        </div>
        {pendingQuery.isLoading ? (
          <LoadingSkeleton rows={2} />
        ) : pendingQuery.error ? (
          <ErrorPanel
            title="Could not load pending requests"
            message="Please try again."
            onRetry={() => pendingQuery.refetch()}
          />
        ) : pendingVisits.length === 0 ? (
          <EmptyState
            icon={<Users size={26} />}
            title="All caught up"
            description="New visitor requests will appear here for your quick approval."
            action={
              <Link to="/visits/new" className={styles.detailsLink} style={{ marginLeft: 0 }}>
                <Plus size={16} aria-hidden="true" />
                Invite a visitor
              </Link>
            }
          />
        ) : (
          <div className={styles.pendingList}>
            {pendingVisits.map((visit) => (
              <PendingVisitCard
                key={visit.id}
                visit={visit}
                onApprove={(v) => setConfirmAction({ type: "approve", visit: v })}
                onReject={(v) => setConfirmAction({ type: "reject", visit: v })}
                pending={pendingMutation}
              />
            ))}
          </div>
        )}
      </SectionCard>

      <div className={styles.twoCol}>
        {/* Upcoming visits */}
        <SectionCard>
          <div className={styles.sectionHeader}>
            <div className={styles.sectionTitleGroup}>
              <span className={styles.sectionIcon} aria-hidden="true">
                <CalendarClock size={18} />
              </span>
              <h2 className={styles.sectionTitle}>Upcoming</h2>
            </div>
            <Link to="/visits?tab=upcoming" className={styles.sectionLink}>
              View all
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
          {upcomingQuery.isLoading ? (
            <LoadingSkeleton rows={2} />
          ) : upcomingVisits.length === 0 ? (
            <p className={styles.emptyText}>No upcoming visits scheduled.</p>
          ) : (
            <ul className={styles.miniList}>
              {upcomingVisits.map((visit) => (
                <li key={visit.id}>
                  <Link to={"/visits/" + visit.id} className={styles.miniListItem}>
                    <span className={styles.miniListLeft}>
                      <Avatar name={visit.visitorName} seed={visit.visitorName} size="sm" shape="rounded" />
                      <span className={styles.miniListText}>
                        <span className={styles.miniListName}>{visit.visitorName}</span>
                        <span className={styles.miniListMeta}>
                          {formatDateTime(visit.expectedAt, tz)}
                        </span>
                      </span>
                    </span>
                    <ChevronRight size={16} className={styles.rowChevron} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        {/* Inside now */}
        <SectionCard>
          <div className={styles.sectionHeader}>
            <div className={styles.sectionTitleGroup}>
              <span className={styles.sectionIcon} aria-hidden="true">
                <DoorOpen size={18} />
              </span>
              <h2 className={styles.sectionTitle}>Inside now</h2>
            </div>
            <Link to="/visits?tab=inside" className={styles.sectionLink}>
              View all
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
          {insideQuery.isLoading ? (
            <LoadingSkeleton rows={2} />
          ) : insideVisits.length === 0 ? (
            <p className={styles.emptyText}>No visitors inside right now.</p>
          ) : (
            <ul className={styles.miniList}>
              {insideVisits.map((visit) => (
                <li key={visit.id}>
                  <Link to={"/visits/" + visit.id} className={styles.miniListItem}>
                    <span className={styles.miniListLeft}>
                      <Avatar name={visit.visitorName} seed={visit.visitorName} size="sm" shape="rounded" />
                      <span className={styles.miniListText}>
                        <span className={styles.miniListName}>{visit.visitorName}</span>
                        <span className={styles.miniListMeta}>
                          Since {visit.enteredAt ? formatDateTime(visit.enteredAt, tz) : "—"}
                        </span>
                      </span>
                    </span>
                    <ChevronRight size={16} className={styles.rowChevron} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      {/* Quick actions strip */}
      <div className={styles.quickActions}>
        <Link to="/visits/new" className={styles.quickActionCard}>
          <span className={styles.quickActionIcon} aria-hidden="true">
            <Users size={18} />
          </span>
          <span className={styles.quickActionBody}>
            <span className={styles.quickActionTitle}>Invite a visitor</span>
            <span className={styles.quickActionDesc}>Pre-approve guests for the gate</span>
          </span>
          <ChevronRight size={16} className={styles.rowChevron} aria-hidden="true" />
        </Link>
        <Link to="/complaints/new" className={styles.quickActionCard}>
          <span className={styles.quickActionIcon} aria-hidden="true">
            <MessageSquareWarning size={18} />
          </span>
          <span className={styles.quickActionBody}>
            <span className={styles.quickActionTitle}>Report an issue</span>
            <span className={styles.quickActionDesc}>Log maintenance or repair requests</span>
          </span>
          <ChevronRight size={16} className={styles.rowChevron} aria-hidden="true" />
        </Link>
        <Link to="/notices" className={styles.quickActionCard}>
          <span className={styles.quickActionIcon} aria-hidden="true">
            <Bell size={18} />
          </span>
          <span className={styles.quickActionBody}>
            <span className={styles.quickActionTitle}>Society notices</span>
            <span className={styles.quickActionDesc}>Read latest announcements</span>
          </span>
          <ChevronRight size={16} className={styles.rowChevron} aria-hidden="true" />
        </Link>
      </div>

      {confirmAction ? (
        <ConfirmDialog
          open={!!confirmAction}
          onOpenChange={(open) => !open && setConfirmAction(null)}
          title={confirmAction.type === "approve" ? "Approve this visit?" : "Reject this visit?"}
          description={
            confirmAction.type === "approve"
              ? confirmAction.visit.visitorName +
                " will be expected at the gate. Security can confirm entry within the validity window."
              : confirmAction.visit.visitorName + " will not be admitted. This cannot be undone."
          }
          confirmLabel={confirmAction.type === "approve" ? "Approve" : "Reject"}
          tone={confirmAction.type === "approve" ? "primary" : "danger"}
          pending={pendingMutation}
          onConfirm={handleConfirm}
        />
      ) : null}
    </div>
  );
}
