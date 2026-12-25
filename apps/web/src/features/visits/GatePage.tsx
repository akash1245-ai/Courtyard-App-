import { LogIn, LogOut, Plus, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiError } from "@/shared/api/client";
import { formatDateTime, formatRelative, maskMobile } from "@/shared/format";
import { useSocietyTimezone } from "@/shared/society";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/Button";
import { ConfirmDialog } from "@/ui/ConfirmDialog";
import { EmptyState } from "@/ui/EmptyState";
import { ErrorPanel } from "@/ui/ErrorPanel";
import { InlineNotice } from "@/ui/InlineNotice";
import { useAnnouncer } from "@/ui/LiveRegion";
import { LoadingSkeleton } from "@/ui/LoadingSkeleton";
import { PageHeading } from "@/ui/PageHeading";
import { SectionCard } from "@/ui/SectionCard";
import { Tabs } from "@/ui/Tabs";
import { VisitStatusBadge } from "./components";
import { useEnterVisit, useExitVisit, useGateVisits } from "./hooks";
import type { Visit, VisitState } from "./types";
import { canEnter, canExit, isTerminalStatus } from "./utils";
import styles from "./visits.module.css";

type GateTab = "expected" | "waiting" | "inside" | "history";

const GATE_TAB_STATUS: Record<GateTab, VisitState | "history"> = {
  expected: "approved",
  waiting: "pending",
  inside: "inside",
  history: "history",
};

type ConfirmAction = { type: "enter" | "exit"; visit: Visit } | null;

function GateVisitCard({
  visit,
  onEnter,
  onExit,
}: {
  visit: Visit;
  onEnter: (v: Visit) => void;
  onExit: (v: Visit) => void;
}) {
  const tz = useSocietyTimezone();
  const showEnter = canEnter(visit);
  const showExit = canExit(visit);

  return (
    <div className={styles.gateCard}>
      <div className={styles.gateCardHeader}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
          <Avatar
            name={visit.visitorName}
            seed={visit.visitorName}
            size="md"
            shape="rounded"
            tone={visit.status === "pending" ? "pending" : "primary"}
          />
          <div style={{ minWidth: 0 }}>
            <p className={styles.gateCardName}>{visit.visitorName}</p>
            <p className={styles.gateCardPurpose}>{visit.purpose}</p>
          </div>
        </div>
        <VisitStatusBadge visit={visit} />
      </div>

      <div className={styles.visitMeta}>
        <span className={styles.visitMetaItem}>{maskMobile(visit.mobile)}</span>
        <span className={styles.visitMetaItem}>Flat {visit.flatId.slice(0, 8)}</span>
        <span className={styles.visitMetaItem}>
          {visit.source === "invite" ? "Invite" : "Walk-in"}
        </span>
      </div>

      {visit.status === "pending" ? (
        <span className={styles.waitingTimer}>
          Waiting {formatRelative(visit.createdAt, tz)} for resident
        </span>
      ) : null}
      {visit.status === "approved" ? (
        <span className={styles.visitMetaItem}>
          Expected {formatRelative(visit.expectedAt, tz)} · Valid until{" "}
          {formatDateTime(visit.expiresAt, tz)}
        </span>
      ) : null}

      {showEnter || showExit ? (
        <div className={styles.gateActions}>
          {showEnter ? (
            <Button variant="primary" onClick={() => onEnter(visit)}>
              <LogIn size={16} aria-hidden="true" />
              Confirm entry
            </Button>
          ) : null}
          {showExit ? (
            <Button variant="secondary" onClick={() => onExit(visit)}>
              <LogOut size={16} aria-hidden="true" />
              Record exit
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function GatePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = (searchParams.get("tab") as GateTab) || "expected";
  const tz = useSocietyTimezone();
  const { announce } = useAnnouncer();

  const [search, setSearch] = useState("");
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const statusFilter = GATE_TAB_STATUS[tab];
  const filters =
    statusFilter === "history"
      ? { limit: 50, search: search || undefined }
      : { status: statusFilter, limit: 50, search: search || undefined };

  const { data, isLoading, error, refetch, dataUpdatedAt } = useGateVisits(filters);

  const enterMutation = useEnterVisit();
  const exitMutation = useExitVisit();

  // For history tab, filter to terminal states client-side.
  const items = (data?.items ?? []).filter((v) =>
    statusFilter === "history" ? isTerminalStatus(v.status) : true,
  );

  const handleTabChange = (id: string) => {
    setSearchParams({ tab: id });
  };

  const handleConfirm = async () => {
    if (!confirmAction) return;
    setActionError(null);
    const { type, visit } = confirmAction;
    try {
      if (type === "enter") {
        await enterMutation.mutateAsync({ id: visit.id, version: visit.version });
        announce("Entry confirmed for " + visit.visitorName + ".");
      } else {
        await exitMutation.mutateAsync({ id: visit.id, version: visit.version });
        announce("Exit recorded for " + visit.visitorName + ".");
      }
      setConfirmAction(null);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "VERSION_CONFLICT") {
          setActionError("This visit was updated. Refreshing…");
          refetch();
        } else if (err.code === "VISIT_EXPIRED") {
          setActionError("This visit has expired.");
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

  const tabs = (
    [
      { id: "expected", label: "Expected" },
      { id: "waiting", label: "Waiting" },
      { id: "inside", label: "Inside" },
      { id: "history", label: "History" },
    ] as const
  ).map((t) => ({ ...t, content: null }));

  const pendingMutation = enterMutation.isPending || exitMutation.isPending;

  return (
    <div className={styles.page}>
      <PageHeading
        title="Gate register"
        description="Verify visitors and confirm entry or exit."
        actions={
          <Link to="/gate/new">
            <Button variant="primary">
              <Plus size={16} aria-hidden="true" />
              Record walk-in
            </Button>
          </Link>
        }
      />

      {actionError ? (
        <InlineNotice tone="danger" title="Action failed">
          {actionError}
        </InlineNotice>
      ) : null}

      <SectionCard>
        <div className={styles.section}>
          <Tabs
            items={tabs}
            activeId={tab}
            onChange={handleTabChange}
            ariaLabel="Gate register tabs"
          />

          <div className={styles.filterGrid}>
            <div className={styles.filterField} style={{ flex: 1 }}>
              <label htmlFor="gate-search" className={styles.filterLabel}>
                Search by name or flat
              </label>
              <input
                id="gate-search"
                type="search"
                autoComplete="off"
                spellCheck={false}
                className={styles.filterInput}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Visitor name or flat…"
              />
            </div>
          </div>

          {isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : error ? (
            <ErrorPanel
              title="Could not load gate register"
              message={error instanceof Error ? error.message : "An error occurred."}
              onRetry={() => refetch()}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck size={28} />}
              title={
                tab === "expected"
                  ? "No expected visitors"
                  : tab === "waiting"
                    ? "No one waiting"
                    : tab === "inside"
                      ? "No visitors inside"
                      : "No history"
              }
              description={
                tab === "expected"
                  ? "Approved visits will appear here."
                  : tab === "waiting"
                    ? "Walk-ins awaiting resident approval will appear here."
                    : "Visitors matching this tab will appear here."
              }
            />
          ) : (
            <div className={styles.section}>
              {items.map((visit) => (
                <GateVisitCard
                  key={visit.id}
                  visit={visit}
                  onEnter={(v) => setConfirmAction({ type: "enter", visit: v })}
                  onExit={(v) => setConfirmAction({ type: "exit", visit: v })}
                />
              ))}
            </div>
          )}

          {dataUpdatedAt ? (
            <p className={styles.lastRefreshed}>
              Last updated {formatRelative(new Date(dataUpdatedAt).toISOString(), tz)}
            </p>
          ) : null}
        </div>
      </SectionCard>

      {confirmAction ? (
        <ConfirmDialog
          open={!!confirmAction}
          onOpenChange={(open) => !open && setConfirmAction(null)}
          title={confirmAction.type === "enter" ? "Confirm entry?" : "Record exit?"}
          description={
            confirmAction.type === "enter"
              ? "Verify " + confirmAction.visit.visitorName + "'s identity before confirming entry."
              : "Record that " + confirmAction.visit.visitorName + " has left the society."
          }
          confirmLabel={confirmAction.type === "enter" ? "Confirm entry" : "Record exit"}
          tone="primary"
          pending={pendingMutation}
          onConfirm={handleConfirm}
        />
      ) : null}
    </div>
  );
}
