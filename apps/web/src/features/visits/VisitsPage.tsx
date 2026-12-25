import { Plus, Users } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "@/shared/auth/AuthProvider";
import { formatDateTime } from "@/shared/format";
import { useSocietyTimezone } from "@/shared/society";
import { Button } from "@/ui/Button";
import { ErrorPanel } from "@/ui/ErrorPanel";
import { FilterBar } from "@/ui/FilterBar";
import { PageHeading } from "@/ui/PageHeading";
import { ResponsiveList } from "@/ui/ResponsiveList";
import { SectionCard } from "@/ui/SectionCard";
import { Tabs } from "@/ui/Tabs";
import { VisitStatusBadge } from "./components";
import { useVisits } from "./hooks";
import type { Visit, VisitState } from "./types";
import { isTerminalStatus } from "./utils";
import styles from "./visits.module.css";

type ResidentTab = "pending" | "upcoming" | "inside" | "past";

const RESIDENT_TAB_STATUS: Record<ResidentTab, VisitState | "past"> = {
  pending: "pending",
  upcoming: "approved",
  inside: "inside",
  past: "past",
};

function ResidentVisitsList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = (searchParams.get("tab") as ResidentTab) || "pending";
  const tz = useSocietyTimezone();

  const statusFilter = RESIDENT_TAB_STATUS[tab];
  const filters = statusFilter === "past" ? { limit: 50 } : { status: statusFilter, limit: 50 };

  const { data, isLoading, error, refetch } = useVisits(filters, { poll: true });

  // For "past" tab, filter to terminal states client-side.
  const items = (data?.items ?? []).filter((v) =>
    statusFilter === "past" ? isTerminalStatus(v.status) : true,
  );

  const handleTabChange = (id: string) => {
    setSearchParams({ tab: id });
  };

  const columns = [
    {
      header: "Visitor",
      primary: true,
      cell: (v: Visit) => (
        <div>
          <div style={{ fontWeight: 600 }}>{v.visitorName}</div>
          <div style={{ fontSize: "var(--text-label)", color: "var(--color-muted)" }}>
            {v.purpose}
          </div>
        </div>
      ),
    },
    {
      header: "Expected",
      cell: (v: Visit) => formatDateTime(v.expectedAt, tz),
    },
    {
      header: "Status",
      cell: (v: Visit) => <VisitStatusBadge visit={v} />,
    },
    {
      header: "Source",
      hideOnMobile: true,
      cell: (v: Visit) => (v.source === "invite" ? "Invite" : "Walk-in"),
    },
  ];

  const tabs = (
    [
      { id: "pending", label: "Pending" },
      { id: "upcoming", label: "Upcoming" },
      { id: "inside", label: "Inside" },
      { id: "past", label: "Past" },
    ] as const
  ).map((t) => ({
    ...t,
    content: null,
  }));

  return (
    <div className={styles.section}>
      <Tabs items={tabs} activeId={tab} onChange={handleTabChange} ariaLabel="Visit status tabs" />
      {error ? (
        <ErrorPanel
          title="Could not load visits"
          message={error instanceof Error ? error.message : "An error occurred."}
          onRetry={() => refetch()}
        />
      ) : (
        <ResponsiveList
          items={items}
          columns={columns}
          keyOf={(v) => v.id}
          rowHref={(v) => "/visits/" + v.id}
          loading={isLoading}
          emptyTitle={tab === "pending" ? "No pending requests" : "No visits here"}
          emptyDescription={
            tab === "pending"
              ? "New visitor requests will appear here for your approval."
              : "Visits matching this filter will appear here."
          }
          emptyAction={
            tab === "pending" ? (
              <Link to="/visits/new">
                <Button variant="primary">
                  <Plus size={16} aria-hidden="true" />
                  Invite a visitor
                </Button>
              </Link>
            ) : undefined
          }
          emptyIcon={<Users size={28} />}
          ariaLabel="Visits list"
        />
      )}
    </div>
  );
}

function AdminVisitsList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tz = useSocietyTimezone();

  const [flatId, setFlatId] = useState(searchParams.get("flatId") ?? "");
  const [status, setStatus] = useState(searchParams.get("status") ?? "");
  const [search, setSearch] = useState(searchParams.get("search") ?? "");
  const [from, setFrom] = useState(searchParams.get("from") ?? "");
  const [before, setBefore] = useState(searchParams.get("before") ?? "");
  const [cursor, setCursor] = useState<string | undefined>(undefined);

  const filters = {
    flatId: flatId || undefined,
    status: (status || undefined) as VisitState | undefined,
    search: search || undefined,
    from: from || undefined,
    before: before || undefined,
    cursor,
    limit: 20,
  };

  const { data, isLoading, error, refetch } = useVisits(filters);

  const hasActiveFilters = !!(flatId || status || search || from || before);

  const applyFilters = () => {
    const params: Record<string, string> = {};
    if (flatId) params.flatId = flatId;
    if (status) params.status = status;
    if (search) params.search = search;
    if (from) params.from = from;
    if (before) params.before = before;
    setSearchParams(params);
    setCursor(undefined);
  };

  const resetFilters = () => {
    setFlatId("");
    setStatus("");
    setSearch("");
    setFrom("");
    setBefore("");
    setCursor(undefined);
    setSearchParams({});
  };

  const columns = [
    {
      header: "Visitor",
      primary: true,
      cell: (v: Visit) => (
        <div>
          <div style={{ fontWeight: 600 }}>{v.visitorName}</div>
          <div style={{ fontSize: "var(--text-label)", color: "var(--color-muted)" }}>
            {v.purpose}
          </div>
        </div>
      ),
    },
    {
      header: "Flat",
      cell: (v: Visit) => v.flatId.slice(0, 8),
    },
    {
      header: "Expected",
      cell: (v: Visit) => formatDateTime(v.expectedAt, tz),
    },
    {
      header: "Status",
      cell: (v: Visit) => <VisitStatusBadge visit={v} />,
    },
    {
      header: "Source",
      hideOnMobile: true,
      cell: (v: Visit) => (v.source === "invite" ? "Invite" : "Walk-in"),
    },
  ];

  return (
    <div className={styles.section}>
      <FilterBar onReset={resetFilters} hasActiveFilters={hasActiveFilters}>
        <div className={styles.filterGrid}>
          <div className={styles.filterField}>
            <label htmlFor="filter-search" className={styles.filterLabel}>
              Search
            </label>
            <input
              id="filter-search"
              type="search"
              className={styles.filterInput}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && applyFilters()}
              placeholder="Name or purpose"
            />
          </div>
          <div className={styles.filterField}>
            <label htmlFor="filter-status" className={styles.filterLabel}>
              Status
            </label>
            <select
              id="filter-status"
              className={styles.filterInput}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="expired">Expired</option>
              <option value="inside">Inside</option>
              <option value="exited">Exited</option>
            </select>
          </div>
          <div className={styles.filterField}>
            <label htmlFor="filter-from" className={styles.filterLabel}>
              From
            </label>
            <input
              id="filter-from"
              type="date"
              className={styles.filterInput}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div className={styles.filterField}>
            <label htmlFor="filter-before" className={styles.filterLabel}>
              Before
            </label>
            <input
              id="filter-before"
              type="date"
              className={styles.filterInput}
              value={before}
              onChange={(e) => setBefore(e.target.value)}
            />
          </div>
          <Button variant="secondary" onClick={applyFilters} type="button">
            Apply
          </Button>
        </div>
      </FilterBar>

      {error ? (
        <ErrorPanel
          title="Could not load visits"
          message={error instanceof Error ? error.message : "An error occurred."}
          onRetry={() => refetch()}
        />
      ) : (
        <>
          <ResponsiveList
            items={data?.items ?? []}
            columns={columns}
            keyOf={(v) => v.id}
            rowHref={(v) => "/visits/" + v.id}
            loading={isLoading}
            emptyTitle="No visits match"
            emptyDescription="Try adjusting your filters."
            emptyIcon={<Users size={28} />}
            ariaLabel="All visits"
          />
          {data?.nextCursor ? (
            <div className={styles.pagination}>
              <Button variant="secondary" onClick={() => setCursor(data.nextCursor)} type="button">
                Load more
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

export function VisitsPage() {
  const { session } = useAuth();
  const role = session?.user.role;

  return (
    <div className={styles.page}>
      <PageHeading
        title="Visits"
        description={
          role === "admin"
            ? "All visitor activity across the society."
            : "Manage your visitor invites and approvals."
        }
        actions={
          role === "resident" ? (
            <Link to="/visits/new">
              <Button variant="primary">
                <Plus size={16} aria-hidden="true" />
                New invite
              </Button>
            </Link>
          ) : undefined
        }
      />
      <SectionCard>{role === "admin" ? <AdminVisitsList /> : <ResidentVisitsList />}</SectionCard>
    </div>
  );
}
