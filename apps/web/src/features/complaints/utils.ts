import type { StatusTone } from "@/ui/StatusBadge";
import type { TimelineKind } from "@/ui/Timeline";
import type { ComplaintNextStatus, ComplaintPriority, ComplaintState } from "./types";

export function complaintStatusTone(status: ComplaintState): StatusTone {
  switch (status) {
    case "open":
      return "pending";
    case "assigned":
    case "in_progress":
      return "info";
    case "resolved":
      return "success";
    case "closed":
      return "neutral";
  }
}

export function complaintPriorityTone(priority: ComplaintPriority): StatusTone {
  switch (priority) {
    case "urgent":
      return "danger";
    case "high":
      return "pending";
    case "normal":
      return "info";
    case "low":
      return "neutral";
  }
}

/** The API permits exactly one forward status transition at a time. */
export function nextComplaintStatus(status: ComplaintState): ComplaintNextStatus | null {
  switch (status) {
    case "assigned":
      return "in_progress";
    case "in_progress":
      return "resolved";
    case "resolved":
      return "closed";
    case "open":
    case "closed":
      return null;
  }
}

export function canAssignComplaint(status: ComplaintState): boolean {
  return status === "open" || status === "assigned" || status === "in_progress";
}

export function canLeaveFeedback(status: ComplaintState): boolean {
  return status === "resolved" || status === "closed";
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

export function complaintUpdateKind(kind: string): string {
  switch (kind) {
    case "created":
      return "REPORTED";
    case "assignment":
      return "ASSIGNMENT";
    case "priority":
      return "PRIORITY";
    case "status":
      return "STATUS";
    case "comment":
      return "COMMENT";
    case "feedback":
      return "FEEDBACK";
    default:
      return "UPDATE";
  }
}

export function complaintUpdateTone(kind: string): TimelineKind {
  switch (kind) {
    case "feedback":
      return "success";
    case "priority":
      return "warning";
    case "created":
    case "assignment":
    case "status":
      return "info";
    default:
      return "neutral";
  }
}
