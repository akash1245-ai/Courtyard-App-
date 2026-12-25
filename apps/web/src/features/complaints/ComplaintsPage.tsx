import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_CATEGORY_LABELS,
  COMPLAINT_PRIORITIES,
  COMPLAINT_PRIORITY_LABELS,
  COMPLAINT_STATE_LABELS,
  COMPLAINT_STATES,
} from "@courtyard/contracts";
import { MessageSquareWarning, Plus } from "lucide-react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ApiError } from "@/shared/api/client";
import { useAuth } from "@/shared/auth/AuthProvider";
import { formatDateTime, shortId } from "@/shared/format";
import { useSocietyTimezone } from "@/shared/society";
import { Button } from "@/ui/Button";
import { ErrorPanel } from "@/ui/ErrorPanel";
import { FilterBar } from "@/ui/FilterBar";
import { PageHeading } from "@/ui/PageHeading";
import { PermissionDenied } from "@/ui/PermissionDenied";
import { type Column, ResponsiveList } from "@/ui/ResponsiveList";
import { SectionCard } from "@/ui/SectionCard";
import { AdminQuickAssign } from "./AdminQuickAssign";
import styles from "./complaints.module.css";
import { ComplaintPriorityBadge, ComplaintStatusBadge } from "./components";
import { useComplaints } from "./hooks";
import type { Complaint, ComplaintFilters, ComplaintPriority } from "./types";

const TRIAGE_ORDER: Record<ComplaintPriority, number> = {
  urgent: 0,
  high: 1,
  normal: 2,
  low: 3,
};

export function ComplaintsPage() {
  const { session } = useAuth();
  const role = session?.user.role;
  const isAdmin = role === "admin";
  const isSecurity = role === "security";
  const tz = useSocietyTimezone();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const category = COMPLAINT_CATEGORIES.find((value) => value === searchParams.get("category"));
  const status = COMPLAINT_STATES.find((value) => value === searchParams.get("status"));
  const priority = COMPLAINT_PRIORITIES.find((value) => value === searchParams.get("priority"));
  const filters: ComplaintFilters = {
    category,
    status: isAdmin ? status : undefined,
    priority: isAdmin ? priority : undefined,
    limit: 20,
  };
  const complaintQuery = useComplaints(filters, { poll: true, enabled: !isSecurity });
  const items = complaintQuery.data?.pages.flatMap((page) => page.items) ?? [];
  if (isAdmin) {
    items.sort(
      (left, right) =>
        TRIAGE_ORDER[left.priority] - TRIAGE_ORDER[right.priority] ||
        Date.parse(right.createdAt) - Date.parse(left.createdAt),
    );
  }
  const hasActiveFilters = Boolean(category || (isAdmin && (status || priority)));

  const updateFilter = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next);
  };

  const resetFilters = () => setSearchParams({});

  const columns: Array<Column<Complaint>> = [
    {
      header: "Issue",
      primary: true,
      cell: (complaint) => (
        <div className={styles.primaryCell}>
          <span className={styles.issueTitle}>
            {COMPLAINT_CATEGORY_LABELS[complaint.category]} · #{shortId(complaint.id)}
          </span>
          <span className={styles.descriptionPreview}>{complaint.description}</span>
        </div>
      ),
    },
    {
      header: "Status",
      cell: (complaint) => <ComplaintStatusBadge status={complaint.status} />,
    },
    {
      header: "Priority",
      cell: (complaint) => <ComplaintPriorityBadge priority={complaint.priority} />,
    },
    {
      header: "Assignee",
      cell: (complaint) => (
        <div className={styles.primaryCell}>
          <span>{complaint.assignee ?? "Unassigned"}</span>
          {isAdmin ? (
            <span className={styles.metaText}>Flat {shortId(complaint.flatId)}</span>
          ) : null}
        </div>
      ),
    },
    {
      header: "Updated",
      cell: (complaint) => formatDateTime(complaint.updatedAt, tz),
    },
    {
      header: "Reported",
      hideOnMobile: true,
      cell: (complaint) => formatDateTime(complaint.createdAt, tz),
    },
  ];

  if (isSecurity) return <PermissionDenied homePath="/gate" />;

  const emptyAction = hasActiveFilters ? (
    <Button variant="secondary" type="button" onClick={resetFilters}>
      Clear filters
    </Button>
  ) : role === "resident" ? (
    <Link to="/complaints/new">
      <Button variant="primary">
        <Plus size={16} aria-hidden="true" />
        Report an issue
      </Button>
    </Link>
  ) : undefined;

  return (
    <div className={styles.page}>
      <PageHeading
        title="Complaints"
        description={
          isAdmin
            ? "Triage, assign and track resident reports."
            : "Report issues and follow their progress."
        }
        actions={
          role === "resident" ? (
            <Link to="/complaints/new">
              <Button variant="primary">
                <Plus size={16} aria-hidden="true" />
                Report an issue
              </Button>
            </Link>
          ) : undefined
        }
      />

      <SectionCard>
        <div className={styles.section}>
          <FilterBar
            onReset={resetFilters}
            hasActiveFilters={hasActiveFilters}
            toggleLabel="Filter complaints"
          >
            <div className={styles.filterGrid}>
              <div className={styles.filterField}>
                <label className={styles.filterLabel} htmlFor="complaint-filter-category">
                  Category
                </label>
                <select
                  id="complaint-filter-category"
                  className={styles.filterInput}
                  value={category ?? ""}
                  onChange={(event) => updateFilter("category", event.target.value)}
                >
                  <option value="">All categories</option>
                  {COMPLAINT_CATEGORIES.map((value) => (
                    <option key={value} value={value}>
                      {COMPLAINT_CATEGORY_LABELS[value]}
                    </option>
                  ))}
                </select>
              </div>

              {isAdmin ? (
                <>
                  <div className={styles.filterField}>
                    <label className={styles.filterLabel} htmlFor="complaint-filter-status">
                      Status
                    </label>
                    <select
                      id="complaint-filter-status"
                      className={styles.filterInput}
                      value={status ?? ""}
                      onChange={(event) => updateFilter("status", event.target.value)}
                    >
                      <option value="">All statuses</option>
                      {COMPLAINT_STATES.map((value) => (
                        <option key={value} value={value}>
                          {COMPLAINT_STATE_LABELS[value]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className={styles.filterField}>
                    <label className={styles.filterLabel} htmlFor="complaint-filter-priority">
                      Priority
                    </label>
                    <select
                      id="complaint-filter-priority"
                      className={styles.filterInput}
                      value={priority ?? ""}
                      onChange={(event) => updateFilter("priority", event.target.value)}
                    >
                      <option value="">All priorities</option>
                      {COMPLAINT_PRIORITIES.map((value) => (
                        <option key={value} value={value}>
                          {COMPLAINT_PRIORITY_LABELS[value]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <Button
                    type="button"
                    variant={status === "open" ? "primary" : "secondary"}
                    aria-pressed={status === "open"}
                    onClick={() => updateFilter("status", status === "open" ? "" : "open")}
                  >
                    Unassigned
                  </Button>
                </>
              ) : null}
            </div>
          </FilterBar>

          {isAdmin && !complaintQuery.error ? (
            <AdminQuickAssign complaints={items} onRefetch={() => void complaintQuery.refetch()} />
          ) : null}

          {complaintQuery.error ? (
            <ErrorPanel
              title="Could not load complaints"
              message={
                complaintQuery.error instanceof Error
                  ? complaintQuery.error.message
                  : "An unexpected error occurred."
              }
              requestId={
                complaintQuery.error instanceof ApiError
                  ? complaintQuery.error.requestId
                  : undefined
              }
              onRetry={() => void complaintQuery.refetch()}
            />
          ) : (
            <ResponsiveList
              items={items}
              columns={columns}
              keyOf={(complaint) => complaint.id}
              rowHref={(complaint) => "/complaints/" + complaint.id + location.search}
              loading={complaintQuery.isLoading}
              emptyTitle={hasActiveFilters ? "No matches" : "No complaints yet"}
              emptyDescription={
                hasActiveFilters
                  ? "Try changing or clearing the filters."
                  : isAdmin
                    ? "Resident reports will appear here."
                    : "Report an issue and track its progress here."
              }
              emptyAction={emptyAction}
              emptyIcon={<MessageSquareWarning size={28} />}
              ariaLabel="Complaints list"
            />
          )}

          {complaintQuery.hasNextPage ? (
            <div className={styles.pagination}>
              <Button
                type="button"
                variant="secondary"
                loading={complaintQuery.isFetchingNextPage}
                disabled={complaintQuery.isFetchingNextPage}
                onClick={() => void complaintQuery.fetchNextPage()}
              >
                Load more
              </Button>
            </div>
          ) : null}

          {complaintQuery.data ? (
            <p className={styles.lastRefreshed}>
              Last refreshed{" "}
              {formatDateTime(new Date(complaintQuery.dataUpdatedAt).toISOString(), tz)}
            </p>
          ) : null}
        </div>
      </SectionCard>
    </div>
  );
}
