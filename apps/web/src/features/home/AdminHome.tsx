import {
  Activity,
  ArrowRight,
  Bell,
  Building2,
  ChevronRight,
  Clock,
  DoorOpen,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { VisitStatusBadge } from "@/features/visits/components";
import { useVisits } from "@/features/visits/hooks";
import { useAuth } from "@/shared/auth/AuthProvider";
import { formatRelative, greeting } from "@/shared/format";
import { useSociety, useSocietyTimezone } from "@/shared/society";
import { Avatar } from "@/ui/Avatar";
import { ErrorPanel } from "@/ui/ErrorPanel";
import { LoadingSkeleton } from "@/ui/LoadingSkeleton";
import { SectionCard } from "@/ui/SectionCard";
import styles from "./home.module.css";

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

export function AdminHome() {
  const { session } = useAuth();
  const { data: society } = useSociety();
  const tz = useSocietyTimezone();
  const name = session?.user.name ?? "";

  const pendingQuery = useVisits({ status: "pending", limit: 10 });
  const insideQuery = useVisits({ status: "inside", limit: 10 });
  const todayQuery = useVisits({ limit: 10 });

  const pendingCount = pendingQuery.data?.items.length ?? 0;
  const insideCount = insideQuery.data?.items.length ?? 0;
  const recentVisits = todayQuery.data?.items ?? [];

  return (
    <div className={styles.page}>
      {/* Flagship emerald hero banner */}
      <section className={styles.heroBanner} aria-label="Admin overview">
        <div className={styles.heroPattern} aria-hidden="true" />
        <div className={styles.heroTopRow}>
          <div className={styles.heroText}>
            <div className={styles.heroEyebrowRow}>
              <span className={styles.heroEyebrow}>Admin</span>
              <span className={styles.heroDate}>
                {society ? `${society.name} · ` : ""}
                {formatToday(tz)}
              </span>
            </div>
            <h1 className={styles.heroTitle}>{greeting(tz) + ", " + firstName(name)}</h1>
            <p className={styles.heroDescription}>
              Society overview, pending approvals, and live gate activity across all blocks.
            </p>
          </div>
          <div className={styles.heroActions}>
            <Link to="/notices/new" className={styles.heroPrimaryBtn}>
              <Bell size={16} aria-hidden="true" />
              Publish notice
            </Link>
            <Link to="/directory" className={styles.heroSecondaryBtn}>
              <Building2 size={16} aria-hidden="true" />
              Directory
            </Link>
          </div>
        </div>
      </section>

      {/* Elevated KPI stat cards */}
      <div className={styles.statGrid}>
        <Link to="/visits?status=pending" className={styles.statCard}>
          <div className={styles.statTop}>
            <span className={`${styles.statIcon} ${styles.statIconPending}`} aria-hidden="true">
              <Clock size={20} />
            </span>
            <ArrowRight size={17} className={styles.statArrow} aria-hidden="true" />
          </div>
          <div>
            <div className={styles.statValue}>{pendingCount}</div>
            <div className={styles.statLabel}>Pending approvals</div>
          </div>
        </Link>

        <Link to="/visits?status=inside" className={styles.statCard}>
          <div className={styles.statTop}>
            <span className={`${styles.statIcon} ${styles.statIconSuccess}`} aria-hidden="true">
              <DoorOpen size={20} />
            </span>
            <ArrowRight size={17} className={styles.statArrow} aria-hidden="true" />
          </div>
          <div>
            <div className={styles.statValue}>{insideCount}</div>
            <div className={styles.statLabel}>Visitors inside</div>
          </div>
        </Link>

        <Link to="/visits" className={styles.statCard}>
          <div className={styles.statTop}>
            <span className={`${styles.statIcon} ${styles.statIconInfo}`} aria-hidden="true">
              <Users size={20} />
            </span>
            <ArrowRight size={17} className={styles.statArrow} aria-hidden="true" />
          </div>
          <div>
            <div className={styles.statValue}>{recentVisits.length}</div>
            <div className={styles.statLabel}>Recent visits</div>
          </div>
        </Link>
      </div>

      <div className={styles.twoCol}>
        {/* Pending approvals overview */}
        <SectionCard>
          <div className={styles.sectionHeader}>
            <div className={styles.sectionTitleGroup}>
              <span
                className={`${styles.sectionIcon} ${styles.sectionIconPending}`}
                aria-hidden="true"
              >
                <Clock size={18} />
              </span>
              <h2 className={styles.sectionTitle}>Pending approvals</h2>
            </div>
            <Link to="/visits?status=pending" className={styles.sectionLink}>
              View all
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
          {pendingQuery.isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : pendingQuery.error ? (
            <ErrorPanel
              title="Could not load"
              message="Please try again."
              onRetry={() => pendingQuery.refetch()}
            />
          ) : pendingCount === 0 ? (
            <p className={styles.emptyText}>No pending approvals across the society.</p>
          ) : (
            <ul className={styles.miniList}>
              {(pendingQuery.data?.items ?? []).map((visit) => (
                <li key={visit.id}>
                  <Link to={"/visits/" + visit.id} className={styles.miniListItem}>
                    <span className={styles.miniListLeft}>
                      <Avatar
                        name={visit.visitorName}
                        seed={visit.visitorName}
                        size="sm"
                        shape="rounded"
                        tone="pending"
                      />
                      <span className={styles.miniListText}>
                        <span className={styles.miniListName}>{visit.visitorName}</span>
                        <span className={styles.miniListMeta}>
                          Flat {visit.flatId.slice(0, 8)} · {visit.purpose}
                        </span>
                      </span>
                    </span>
                    <span className={styles.miniListRight}>
                      <VisitStatusBadge visit={visit} />
                      <ChevronRight size={15} className={styles.rowChevron} aria-hidden="true" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        {/* Currently inside */}
        <SectionCard>
          <div className={styles.sectionHeader}>
            <div className={styles.sectionTitleGroup}>
              <span className={styles.sectionIcon} aria-hidden="true">
                <DoorOpen size={18} />
              </span>
              <h2 className={styles.sectionTitle}>Inside now</h2>
            </div>
            <Link to="/visits?status=inside" className={styles.sectionLink}>
              View all
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
          {insideQuery.isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : insideQuery.error ? (
            <ErrorPanel
              title="Could not load"
              message="Please try again."
              onRetry={() => insideQuery.refetch()}
            />
          ) : insideCount === 0 ? (
            <p className={styles.emptyText}>No visitors inside right now.</p>
          ) : (
            <ul className={styles.miniList}>
              {(insideQuery.data?.items ?? []).map((visit) => (
                <li key={visit.id}>
                  <Link to={"/visits/" + visit.id} className={styles.miniListItem}>
                    <span className={styles.miniListLeft}>
                      <Avatar name={visit.visitorName} seed={visit.visitorName} size="sm" shape="rounded" />
                      <span className={styles.miniListText}>
                        <span className={styles.miniListName}>{visit.visitorName}</span>
                        <span className={styles.miniListMeta}>
                          Flat {visit.flatId.slice(0, 8)}
                        </span>
                      </span>
                    </span>
                    <span className={styles.miniListRight}>
                      <span className={styles.miniListMeta}>
                        {visit.enteredAt ? formatRelative(visit.enteredAt, tz) : ""}
                      </span>
                      <ChevronRight size={15} className={styles.rowChevron} aria-hidden="true" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      {/* Recent activity */}
      <SectionCard>
        <div className={styles.sectionHeader}>
          <div className={styles.sectionTitleGroup}>
            <span className={styles.sectionIcon} aria-hidden="true">
              <Activity size={18} />
            </span>
            <h2 className={styles.sectionTitle}>Recent visit activity</h2>
          </div>
          <Link to="/visits" className={styles.sectionLink}>
            View all visits
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>
        {todayQuery.isLoading ? (
          <LoadingSkeleton rows={4} />
        ) : todayQuery.error ? (
          <ErrorPanel
            title="Could not load activity"
            message="Please try again."
            onRetry={() => todayQuery.refetch()}
          />
        ) : recentVisits.length === 0 ? (
          <p className={styles.emptyText}>No recent visit activity.</p>
        ) : (
          <ul className={styles.miniList}>
            {recentVisits.map((visit) => (
              <li key={visit.id}>
                <Link to={"/visits/" + visit.id} className={styles.miniListItem}>
                  <span className={styles.miniListLeft}>
                    <Avatar name={visit.visitorName} seed={visit.visitorName} size="sm" shape="rounded" />
                    <span className={styles.miniListText}>
                      <span className={styles.miniListName}>{visit.visitorName}</span>
                      <span className={styles.miniListMeta}>
                        Flat {visit.flatId.slice(0, 8)} · {visit.purpose}
                      </span>
                    </span>
                  </span>
                  <span className={styles.miniListRight}>
                    <VisitStatusBadge visit={visit} />
                    <span className={styles.miniListMeta}>
                      {formatRelative(visit.createdAt, tz)}
                    </span>
                    <ChevronRight size={15} className={styles.rowChevron} aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
