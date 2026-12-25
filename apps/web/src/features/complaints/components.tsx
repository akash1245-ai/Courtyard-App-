import { COMPLAINT_PRIORITY_LABELS, COMPLAINT_STATE_LABELS } from "@courtyard/contracts";
import { AlertTriangle } from "lucide-react";
import { StatusBadge } from "@/ui/StatusBadge";
import type { ComplaintPriority, ComplaintState } from "./types";
import { complaintPriorityTone, complaintStatusTone } from "./utils";

export function ComplaintStatusBadge({ status }: { status: ComplaintState }) {
  return (
    <StatusBadge tone={complaintStatusTone(status)}>{COMPLAINT_STATE_LABELS[status]}</StatusBadge>
  );
}

export function ComplaintPriorityBadge({ priority }: { priority: ComplaintPriority }) {
  return (
    <StatusBadge
      tone={complaintPriorityTone(priority)}
      icon={priority === "urgent" ? <AlertTriangle size={13} /> : undefined}
    >
      {COMPLAINT_PRIORITY_LABELS[priority]}
    </StatusBadge>
  );
}
