import { NOTICE_TOPIC_LABELS, NOTICE_TOPICS } from "@courtyard/contracts";
import { Bell, Plus } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "@/shared/auth/AuthProvider";
import { formatDate, formatTime } from "@/shared/format";
import { useSocietyTimezone } from "@/shared/society";
import { Button } from "@/ui/Button";
import { ErrorPanel } from "@/ui/ErrorPanel";
import { PageHeading } from "@/ui/PageHeading";
import { PermissionDenied } from "@/ui/PermissionDenied";
import { ResponsiveList } from "@/ui/ResponsiveList";
import { SectionCard } from "@/ui/SectionCard";
import { Tabs } from "@/ui/Tabs";
import { NoticeTitleCell, NoticeTopicBadge } from "./components";
import { useBlocks, useNotices } from "./hooks";
import styles from "./notices.module.css";
import type { Notice, NoticeListFilters, NoticeTopic } from "./types";
import { audienceLabel } from "./utils";

function useFeedParams() {
  const [searchParams, setSearchParams] = useSearchParams();
  const categoryParam = searchParams.get("category");
  const category =
    categoryParam && (NOTICE_TOPICS as readonly string[]).includes(categoryParam)
      ? (categoryParam as NoticeTopic)
      : undefined;
  const setParam = (key: string, value: string | null) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value === null) next.delete(key);
      else next.set(key, value);
      return next;
    });
  };
  return { searchParams, category, setParam };
}

function CategoryFilter({
  category,
  onChange,
}: {
  category: NoticeTopic | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <div className={styles.filterField}>
      <label htmlFor="notice-category-filter" className={styles.filterLabel}>
        Category
      </label>
      <select
        id="notice-category-filter"
        className="select"
        value={category ?? ""}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">All categories</option>
        {NOTICE_TOPICS.map((topic) => (
          <option key={topic} value={topic}>
            {NOTICE_TOPIC_LABELS[topic]}
          </option>
        ))}
      </select>
    </div>
  );
}

function ResidentNoticesFeed() {
  const { searchParams, category, setParam } = useFeedParams();
  const tz = useSocietyTimezone();
  const tab = searchParams.get("tab") === "all" ? "all" : "unread";

  const filters: NoticeListFilters = {
    unread: tab === "unread" ? true : undefined,
    category,
    limit: 20,
  };
  const query = useNotices(filters, { poll: true });
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];

  const columns = [
    { header: "Notice", primary: true, cell: (n: Notice) => <NoticeTitleCell notice={n} /> },
    { header: "Category", cell: (n: Notice) => <NoticeTopicBadge topic={n.category} /> },
    { header: "Published", cell: (n: Notice) => formatDate(n.publishedAt ?? n.createdAt, tz) },
    { header: "Files", hideOnMobile: true, cell: (n: Notice) => n.files.length },
  ];

  return (
    <div className={styles.section}>
      <Tabs
        items={[
          { id: "unread", label: "Unread", content: null },
          { id: "all", label: "All", content: null },
        ]}
        activeId={tab}
        onChange={(id) => setParam("tab", id === "unread" ? null : id)}
        ariaLabel="Notice feed tabs"
      />
      <div className={styles.filterGrid}>
        <CategoryFilter
          category={category}
          onChange={(value) => setParam("category", value || null)}
        />
      </div>
      {query.isError ? (
        <ErrorPanel
          title="Could not load notices"
          message={query.error instanceof Error ? query.error.message : "An error occurred."}
          onRetry={() => query.refetch()}
        />
      ) : (
        <>
          <ResponsiveList
            items={items}
            columns={columns}
            keyOf={(n) => n.id}
            rowHref={(n) => "/notices/" + n.id}
            loading={query.isLoading}
            emptyTitle={tab === "unread" ? "No unread notices" : "No notices yet"}
            emptyDescription={
              tab === "unread"
                ? "You're all caught up. New notices will appear here."
                : "Society circulars and announcements will appear here."
            }
            emptyIcon={<Bell size={28} />}
            ariaLabel="Notices"
          />
          {query.hasNextPage ? (
            <div className={styles.pagination}>
              <Button
                variant="secondary"
                type="button"
                onClick={() => query.fetchNextPage()}
                loading={query.isFetchingNextPage}
              >
                Load more
              </Button>
            </div>
          ) : null}
          {query.dataUpdatedAt > 0 ? (
            <p className={styles.lastRefreshed}>
              Last updated {formatTime(new Date(query.dataUpdatedAt).toISOString(), tz)}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

function AdminNoticesFeed() {
  const { searchParams, category, setParam } = useFeedParams();
  const tz = useSocietyTimezone();
  const blocksQuery = useBlocks();
  const tab = searchParams.get("tab") === "drafts" ? "drafts" : "published";

  const filters: NoticeListFilters = {
    published: tab === "drafts" ? false : true,
    category,
    limit: 20,
  };
  const query = useNotices(filters);
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const blocks = blocksQuery.data?.items;

  const columns = [
    { header: "Notice", primary: true, cell: (n: Notice) => <NoticeTitleCell notice={n} /> },
    { header: "Category", cell: (n: Notice) => <NoticeTopicBadge topic={n.category} /> },
    { header: "Audience", cell: (n: Notice) => audienceLabel(n, blocks) },
    {
      header: tab === "drafts" ? "Created" : "Published",
      cell: (n: Notice) => formatDate(n.publishedAt ?? n.createdAt, tz),
    },
    { header: "Files", hideOnMobile: true, cell: (n: Notice) => n.files.length },
    {
      header: "Actions",
      hideOnMobile: true,
      cell: (n: Notice) => (
        <Link className={styles.editLink} to={"/notices/" + n.id + "/edit"}>
          Edit
        </Link>
      ),
    },
  ];

  return (
    <div className={styles.section}>
      <Tabs
        items={[
          { id: "published", label: "Published", content: null },
          { id: "drafts", label: "Drafts", content: null },
        ]}
        activeId={tab}
        onChange={(id) => setParam("tab", id === "published" ? null : id)}
        ariaLabel="Notice status tabs"
      />
      <div className={styles.filterGrid}>
        <CategoryFilter
          category={category}
          onChange={(value) => setParam("category", value || null)}
        />
      </div>
      {query.isError ? (
        <ErrorPanel
          title="Could not load notices"
          message={query.error instanceof Error ? query.error.message : "An error occurred."}
          onRetry={() => query.refetch()}
        />
      ) : (
        <>
          <ResponsiveList
            items={items}
            columns={columns}
            keyOf={(n) => n.id}
            rowHref={(n) => "/notices/" + n.id}
            loading={query.isLoading}
            emptyTitle={tab === "drafts" ? "No drafts" : "No published notices"}
            emptyDescription={
              tab === "drafts"
                ? "Drafts you save from the notice editor will appear here."
                : "Published notices will appear here."
            }
            emptyIcon={<Bell size={28} />}
            emptyAction={
              tab === "drafts" ? (
                <Link to="/notices/new">
                  <Button variant="primary">
                    <Plus size={16} aria-hidden="true" />
                    New notice
                  </Button>
                </Link>
              ) : undefined
            }
            ariaLabel="Notices"
          />
          {query.hasNextPage ? (
            <div className={styles.pagination}>
              <Button
                variant="secondary"
                type="button"
                onClick={() => query.fetchNextPage()}
                loading={query.isFetchingNextPage}
              >
                Load more
              </Button>
            </div>
          ) : null}
          {query.dataUpdatedAt > 0 ? (
            <p className={styles.lastRefreshed}>
              Last updated {formatTime(new Date(query.dataUpdatedAt).toISOString(), tz)}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

export function NoticesPage() {
  const { session } = useAuth();
  const role = session?.user.role;

  if (role === "admin") {
    return (
      <div className={styles.page}>
        <PageHeading
          title="Notices"
          description="Drafts and published circulars for the society."
          actions={
            <Link to="/notices/new">
              <Button variant="primary">
                <Plus size={16} aria-hidden="true" />
                New notice
              </Button>
            </Link>
          }
        />
        <SectionCard>
          <AdminNoticesFeed />
        </SectionCard>
      </div>
    );
  }

  if (role === "resident") {
    return (
      <div className={styles.page}>
        <PageHeading title="Notices" description="Circulars and announcements for your home." />
        <SectionCard>
          <ResidentNoticesFeed />
        </SectionCard>
      </div>
    );
  }

  return <PermissionDenied homePath={role === "security" ? "/gate" : "/home"} />;
}
