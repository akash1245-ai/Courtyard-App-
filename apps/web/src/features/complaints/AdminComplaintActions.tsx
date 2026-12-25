import {
  COMPLAINT_PRIORITIES,
  COMPLAINT_PRIORITY_LABELS,
  COMPLAINT_STATE_LABELS,
  LIMITS,
  multilineText,
} from "@courtyard/contracts";
import { useEffect, useState } from "react";
import { ApiError } from "@/shared/api/client";
import { Button } from "@/ui/Button";
import { ConfirmDialog } from "@/ui/ConfirmDialog";
import { FormField } from "@/ui/FormField";
import { InlineNotice } from "@/ui/InlineNotice";
import { useAnnouncer } from "@/ui/LiveRegion";
import { SectionCard } from "@/ui/SectionCard";
import styles from "./complaints.module.css";
import {
  useAssignComplaint,
  useStaff,
  useUpdateComplaintPriority,
  useUpdateComplaintStatus,
} from "./hooks";
import type { Complaint, ComplaintPriority } from "./types";
import { canAssignComplaint, nextComplaintStatus } from "./utils";

const resolutionSchema = multilineText(LIMITS.resolutionMin, LIMITS.resolutionMax);

interface AdminComplaintActionsProps {
  complaint: Complaint;
  onRefetch: () => void;
}

export function AdminComplaintActions({ complaint, onRefetch }: AdminComplaintActionsProps) {
  const { announce } = useAnnouncer();
  const staffQuery = useStaff();
  const assignMutation = useAssignComplaint();
  const priorityMutation = useUpdateComplaintPriority();
  const statusMutation = useUpdateComplaintStatus();
  const [staffId, setStaffId] = useState(complaint.staffId ?? "");
  const [priority, setPriority] = useState<ComplaintPriority>(complaint.priority);
  const [resolution, setResolution] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: status changes reset the confirmation state
  useEffect(() => {
    setStaffId(complaint.staffId ?? "");
    setPriority(complaint.priority);
    setConfirmClose(false);
  }, [complaint.staffId, complaint.priority, complaint.status]);

  const activeStaff = (staffQuery.data?.items ?? []).filter((member) => member.active);
  const nextStatus = nextComplaintStatus(complaint.status);
  const pending =
    assignMutation.isPending || priorityMutation.isPending || statusMutation.isPending;
  const currentStaffMissing = Boolean(
    complaint.staffId &&
      complaint.assignee &&
      !activeStaff.some((member) => member.id === complaint.staffId),
  );
  const statusActionLabel =
    nextStatus === "in_progress"
      ? "Start work"
      : nextStatus === "resolved"
        ? "Mark as resolved"
        : nextStatus === "closed"
          ? "Close complaint"
          : null;

  const handleError = (error: unknown) => {
    if (error instanceof ApiError) {
      if (error.code === "VERSION_CONFLICT") {
        setActionError("This complaint changed. Refreshing so you can review the latest version.");
        onRefetch();
      } else {
        setActionError(error.message);
      }
    } else {
      setActionError("An unexpected error occurred. Please try again.");
    }
    setConfirmClose(false);
  };

  const handleAssign = async () => {
    if (!staffId || staffId === complaint.staffId) return;
    setActionError(null);
    try {
      await assignMutation.mutateAsync({ id: complaint.id, version: complaint.version, staffId });
      announce(complaint.staffId ? "Complaint reassigned." : "Complaint assigned.");
    } catch (error) {
      handleError(error);
    }
  };

  const handlePriority = async () => {
    if (priority === complaint.priority) return;
    setActionError(null);
    try {
      await priorityMutation.mutateAsync({
        id: complaint.id,
        version: complaint.version,
        priority,
      });
      announce("Priority updated to " + COMPLAINT_PRIORITY_LABELS[priority] + ".");
    } catch (error) {
      handleError(error);
    }
  };

  const handleStatus = async () => {
    if (!nextStatus) return;
    let resolutionValue: string | undefined;
    if (nextStatus === "resolved") {
      const parsed = resolutionSchema.safeParse(resolution);
      if (!parsed.success) {
        setActionError(parsed.error.issues[0]?.message ?? "Describe the resolution.");
        return;
      }
      resolutionValue = parsed.data;
    }

    setActionError(null);
    try {
      await statusMutation.mutateAsync({
        id: complaint.id,
        version: complaint.version,
        status: nextStatus,
        ...(resolutionValue === undefined ? {} : { resolution: resolutionValue }),
      });
      setResolution("");
      setConfirmClose(false);
      announce(
        nextStatus === "in_progress"
          ? "Work started on the complaint."
          : nextStatus === "resolved"
            ? "Complaint marked as resolved."
            : "Complaint closed.",
      );
    } catch (error) {
      handleError(error);
    }
  };

  if (complaint.status === "closed") {
    return (
      <SectionCard>
        <InlineNotice tone="info" title="Complaint closed">
          No further admin changes can be made. The resident can still leave feedback.
        </InlineNotice>
      </SectionCard>
    );
  }

  return (
    <>
      <SectionCard>
        <div className={styles.section}>
          <h2 className={styles.sectionTitle}>Manage complaint</h2>
          {actionError ? (
            <InlineNotice tone="danger" title="Action failed">
              {actionError}
            </InlineNotice>
          ) : null}

          {canAssignComplaint(complaint.status) ? (
            <div className={styles.actionGroup}>
              <h3 className={styles.actionGroupTitle}>Assignment</h3>
              {staffQuery.error ? (
                <InlineNotice tone="danger" title="Could not load staff">
                  {staffQuery.error instanceof Error
                    ? staffQuery.error.message
                    : "Please try again."}
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void staffQuery.refetch()}
                  >
                    Retry
                  </Button>
                </InlineNotice>
              ) : null}
              <div className={styles.actionRow}>
                <div className={styles.actionRowField}>
                  <FormField
                    label="Assign to"
                    htmlFor="complaint-staff"
                    hint="Active staff are shown with their trade."
                  >
                    <select
                      id="complaint-staff"
                      className="select"
                      value={staffId}
                      onChange={(event) => setStaffId(event.target.value)}
                      disabled={pending || staffQuery.isLoading || Boolean(staffQuery.error)}
                    >
                      <option value="">
                        {staffQuery.isLoading ? "Loading staff…" : "Select a staff member"}
                      </option>
                      {currentStaffMissing ? (
                        <option value={complaint.staffId ?? ""}>
                          {complaint.assignee} (current)
                        </option>
                      ) : null}
                      {activeStaff.map((member) => (
                        <option key={member.id} value={member.id}>
                          {member.name} — {member.trade}
                        </option>
                      ))}
                    </select>
                  </FormField>
                </div>
                <Button
                  type="button"
                  variant="primary"
                  loading={assignMutation.isPending}
                  disabled={
                    !staffId ||
                    staffId === complaint.staffId ||
                    pending ||
                    Boolean(staffQuery.error)
                  }
                  onClick={() => void handleAssign()}
                >
                  {complaint.staffId ? "Reassign" : "Assign"}
                </Button>
              </div>
            </div>
          ) : null}

          <div className={styles.actionGroup}>
            <h3 className={styles.actionGroupTitle}>Priority</h3>
            <div className={styles.actionRow}>
              <div className={styles.actionRowField}>
                <FormField label="Triage priority" htmlFor="complaint-priority">
                  <select
                    id="complaint-priority"
                    className="select"
                    value={priority}
                    onChange={(event) => setPriority(event.target.value as ComplaintPriority)}
                    disabled={pending}
                  >
                    {COMPLAINT_PRIORITIES.map((value) => (
                      <option key={value} value={value}>
                        {COMPLAINT_PRIORITY_LABELS[value]}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>
              <Button
                type="button"
                variant="secondary"
                loading={priorityMutation.isPending}
                disabled={priority === complaint.priority || pending}
                onClick={() => void handlePriority()}
              >
                Update priority
              </Button>
            </div>
          </div>

          <div className={styles.actionGroup}>
            <h3 className={styles.actionGroupTitle}>Status</h3>
            {nextStatus ? (
              <>
                {nextStatus === "resolved" ? (
                  <FormField
                    label="Resolution"
                    htmlFor="complaint-resolution"
                    hint={
                      "Required, " +
                      LIMITS.resolutionMin +
                      " to " +
                      LIMITS.resolutionMax +
                      " characters."
                    }
                  >
                    <textarea
                      id="complaint-resolution"
                      className="textarea"
                      rows={4}
                      maxLength={LIMITS.resolutionMax}
                      value={resolution}
                      onChange={(event) => setResolution(event.target.value)}
                      disabled={pending}
                      placeholder="Describe what was done to resolve the issue."
                    />
                  </FormField>
                ) : null}
                <div className={styles.actions}>
                  <Button
                    type="button"
                    variant="primary"
                    loading={statusMutation.isPending}
                    disabled={pending}
                    onClick={() => {
                      if (nextStatus === "closed") setConfirmClose(true);
                      else void handleStatus();
                    }}
                  >
                    {statusActionLabel}
                  </Button>
                </div>
                <p className={styles.metaText}>Next state: {COMPLAINT_STATE_LABELS[nextStatus]}</p>
              </>
            ) : (
              <p className={styles.metaText}>Assign a staff member before starting work.</p>
            )}
          </div>
        </div>
      </SectionCard>

      <ConfirmDialog
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title="Close this complaint?"
        description="The resident can still leave feedback, but no further admin changes can be made."
        confirmLabel="Close complaint"
        tone="primary"
        pending={statusMutation.isPending}
        onConfirm={() => void handleStatus()}
      />
    </>
  );
}
