import { VISIT_STATUS_LABELS, VISIT_WINDOW_MINUTES_BEFORE } from "@courtyard/contracts";
import type { StatusTone } from "@/ui/StatusBadge";
import type { Visit, VisitState } from "./types";

/** Map a visit state to a StatusBadge tone. */
export function visitStatusTone(status: VisitState): StatusTone {
  switch (status) {
    case "pending":
      return "pending";
    case "approved":
      return "success";
    case "rejected":
      return "danger";
    case "inside":
      return "info";
    case "expired":
    case "exited":
      return "neutral";
  }
}

/** Human label for a visit state. */
export function visitStatusLabel(status: VisitState): string {
  return VISIT_STATUS_LABELS[status];
}

/** Terminal states — no further action possible. */
const TERMINAL_STATES: ReadonlySet<VisitState> = new Set<VisitState>([
  "rejected",
  "expired",
  "exited",
]);

export function isTerminalStatus(status: VisitState): boolean {
  return TERMINAL_STATES.has(status);
}

/** Resident can approve/reject a pending visit for their own flat. */
export function canDecide(visit: Visit): boolean {
  return visit.status === "pending";
}

/** Security can confirm entry when approved and within the validity window. */
export function canEnter(visit: Visit, now: Date = new Date()): boolean {
  if (visit.status !== "approved") return false;
  const expected = new Date(visit.expectedAt);
  const expires = new Date(visit.expiresAt);
  const windowStart = new Date(expected.getTime() - VISIT_WINDOW_MINUTES_BEFORE * 60_000);
  return now >= windowStart && now <= expires;
}

/** Security can record exit when the visitor is inside. */
export function canExit(visit: Visit): boolean {
  return visit.status === "inside";
}

/** Whether the visit is still actionable by security (not terminal, not stale). */
export function isActionable(visit: Visit): boolean {
  return !isTerminalStatus(visit.status);
}

/** Short source label. */
export function visitSourceLabel(source: Visit["source"]): string {
  return source === "invite" ? "Invite" : "Walk-in";
}
