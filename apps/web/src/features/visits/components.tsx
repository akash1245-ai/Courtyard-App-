import { Clock, MapPin, Phone, User } from "lucide-react";
import { formatDateTime, formatRelative, maskMobile } from "@/shared/format";
import { useSocietyTimezone } from "@/shared/society";
import { StatusBadge } from "@/ui/StatusBadge";
import type { Visit } from "./types";
import { visitSourceLabel, visitStatusLabel, visitStatusTone } from "./utils";
import styles from "./visits.module.css";

/** Status badge for a visit. */
export function VisitStatusBadge({ visit }: { visit: Visit }) {
  return (
    <StatusBadge tone={visitStatusTone(visit.status)}>{visitStatusLabel(visit.status)}</StatusBadge>
  );
}

/** Inline meta row: source, expected time, flat. */
export function VisitMeta({ visit }: { visit: Visit }) {
  const tz = useSocietyTimezone();
  return (
    <div className={styles.visitMeta}>
      <span className={styles.visitMetaItem}>
        <User size={14} aria-hidden="true" />
        {visitSourceLabel(visit.source)}
      </span>
      <span className={styles.visitMetaItem}>
        <Clock size={14} aria-hidden="true" />
        {formatDateTime(visit.expectedAt, tz)}
      </span>
      <span className={styles.visitMetaItem}>
        <MapPin size={14} aria-hidden="true" />
        Flat {visit.flatId.slice(0, 8)}
      </span>
    </div>
  );
}

/** Visitor identity line with masked mobile. */
export function VisitorIdentity({ visit }: { visit: Visit }) {
  return (
    <div className={styles.visitMeta}>
      <span className={styles.visitMetaItem}>
        <User size={14} aria-hidden="true" />
        {visit.visitorName}
      </span>
      <span className={styles.visitMetaItem}>
        <Phone size={14} aria-hidden="true" />
        {maskMobile(visit.mobile)}
      </span>
    </div>
  );
}

/** Relative time until expiry or expected arrival. */
export function VisitTimer({ visit }: { visit: Visit }) {
  const tz = useSocietyTimezone();
  if (visit.status === "pending") {
    return (
      <span className={styles.waitingTimer}>Waiting {formatRelative(visit.createdAt, tz)}</span>
    );
  }
  if (visit.status === "approved") {
    return (
      <span className={styles.visitMetaItem}>Expected {formatRelative(visit.expectedAt, tz)}</span>
    );
  }
  return null;
}
