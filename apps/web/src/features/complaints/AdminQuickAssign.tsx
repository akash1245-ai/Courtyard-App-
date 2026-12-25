import { COMPLAINT_CATEGORY_LABELS } from "@courtyard/contracts";
import { UserPlus } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ApiError } from "@/shared/api/client";
import { shortId } from "@/shared/format";
import { Button } from "@/ui/Button";
import { FormField } from "@/ui/FormField";
import { InlineNotice } from "@/ui/InlineNotice";
import { useAnnouncer } from "@/ui/LiveRegion";
import styles from "./complaints.module.css";
import { useAssignComplaint, useStaff } from "./hooks";
import type { Complaint } from "./types";
import { canAssignComplaint } from "./utils";

interface AdminQuickAssignProps {
  complaints: Complaint[];
  onRefetch: () => void;
}

export function AdminQuickAssign({ complaints, onRefetch }: AdminQuickAssignProps) {
  const { announce } = useAnnouncer();
  const staffQuery = useStaff();
  const assignMutation = useAssignComplaint();
  const [complaintId, setComplaintId] = useState("");
  const [staffId, setStaffId] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const assignable = complaints.filter((complaint) => canAssignComplaint(complaint.status));
  const activeStaff = (staffQuery.data?.items ?? []).filter((member) => member.active);
  const pending = assignMutation.isPending;

  if (assignable.length === 0) return null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const complaint = assignable.find((item) => item.id === complaintId);
    if (!complaint || !staffId) {
      setActionError("Choose a complaint and an active staff member.");
      return;
    }

    setActionError(null);
    try {
      await assignMutation.mutateAsync({
        id: complaint.id,
        version: complaint.version,
        staffId,
      });
      setComplaintId("");
      setStaffId("");
      announce("Assignment saved.");
    } catch (error) {
      if (error instanceof ApiError) {
        setActionError(error.message);
        if (error.code === "VERSION_CONFLICT") onRefetch();
      } else {
        setActionError("An unexpected error occurred. Please try again.");
      }
    }
  };

  return (
    <details className={styles.quickAssign}>
      <summary className={styles.quickAssignToggle}>Quick assign</summary>
      <div className={styles.quickAssignBody}>
        <p className={styles.metaText}>
          Assign or reassign without leaving these filtered results.
        </p>
        {actionError ? (
          <InlineNotice tone="danger" title="Could not save the assignment">
            {actionError}
          </InlineNotice>
        ) : null}
        {staffQuery.error ? (
          <InlineNotice tone="danger" title="Could not load staff">
            {staffQuery.error instanceof Error ? staffQuery.error.message : "Please try again."}
            <Button type="button" variant="secondary" onClick={() => void staffQuery.refetch()}>
              Retry
            </Button>
          </InlineNotice>
        ) : null}
        <form className={styles.quickAssignForm} onSubmit={handleSubmit} noValidate>
          <div className={styles.quickAssignField}>
            <FormField label="Complaint" htmlFor="quick-assign-complaint">
              <select
                id="quick-assign-complaint"
                className="select"
                value={complaintId}
                onChange={(event) => setComplaintId(event.target.value)}
                disabled={pending}
              >
                <option value="">Select a complaint</option>
                {assignable.map((complaint) => (
                  <option key={complaint.id} value={complaint.id}>
                    {COMPLAINT_CATEGORY_LABELS[complaint.category]} #{shortId(complaint.id)} —{" "}
                    {complaint.assignee ?? "Unassigned"}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
          <div className={styles.quickAssignField}>
            <FormField label="Staff member" htmlFor="quick-assign-staff">
              <select
                id="quick-assign-staff"
                className="select"
                value={staffId}
                onChange={(event) => setStaffId(event.target.value)}
                disabled={pending || staffQuery.isLoading || Boolean(staffQuery.error)}
              >
                <option value="">
                  {staffQuery.isLoading ? "Loading staff…" : "Select active staff"}
                </option>
                {activeStaff.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name} — {member.trade}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
          <Button
            type="submit"
            variant="primary"
            loading={pending}
            disabled={pending || staffQuery.isLoading || Boolean(staffQuery.error)}
          >
            <UserPlus size={16} aria-hidden="true" />
            Save assignment
          </Button>
        </form>
      </div>
    </details>
  );
}
