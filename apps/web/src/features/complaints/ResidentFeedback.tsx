import { LIMITS } from "@courtyard/contracts";
import { Send } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ApiError } from "@/shared/api/client";
import { Button } from "@/ui/Button";
import { FormField } from "@/ui/FormField";
import { InlineNotice } from "@/ui/InlineNotice";
import { useAnnouncer } from "@/ui/LiveRegion";
import { SectionCard } from "@/ui/SectionCard";
import styles from "./complaints.module.css";
import { useAddComplaintUpdate } from "./hooks";
import type { Complaint } from "./types";
import { canLeaveFeedback } from "./utils";

interface ResidentFeedbackProps {
  complaint: Complaint;
  isAuthor: boolean;
  onRefetch: () => void;
}

export function ResidentFeedback({ complaint, isAuthor, onRefetch }: ResidentFeedbackProps) {
  const { announce } = useAnnouncer();
  const feedbackMutation = useAddComplaintUpdate();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  if (!isAuthor) return null;

  if (!canLeaveFeedback(complaint.status)) {
    return (
      <SectionCard>
        <InlineNotice tone="info" title="Feedback opens after resolution">
          You can share feedback once this complaint is resolved.
        </InlineNotice>
      </SectionCard>
    );
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) {
      setError("Enter your feedback before sending.");
      return;
    }

    setError(undefined);
    try {
      await feedbackMutation.mutateAsync({
        id: complaint.id,
        version: complaint.version,
        kind: "feedback",
        body: trimmed,
      });
      setBody("");
      announce("Feedback sent. Thank you.");
    } catch (caught) {
      if (caught instanceof ApiError) {
        if (caught.code === "VERSION_CONFLICT") {
          setError("This complaint changed. Refreshing so you can try again.");
          onRefetch();
        } else {
          setError(caught.message);
        }
      } else {
        setError("An unexpected error occurred. Please try again.");
      }
    }
  };

  return (
    <SectionCard>
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Share feedback</h2>
        <p className={styles.metaText}>Tell the society how the resolution worked for you.</p>
        <form className={styles.feedbackForm} onSubmit={handleSubmit} noValidate>
          <FormField
            label="Your feedback"
            htmlFor="complaint-feedback"
            hint={body.length + "/" + LIMITS.feedbackMax + " characters"}
            error={error}
          >
            <textarea
              id="complaint-feedback"
              className="textarea"
              rows={4}
              maxLength={LIMITS.feedbackMax}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              aria-invalid={Boolean(error)}
              disabled={feedbackMutation.isPending}
            />
          </FormField>
          <Button
            type="submit"
            variant="primary"
            loading={feedbackMutation.isPending}
            disabled={feedbackMutation.isPending}
            fullWidth
          >
            <Send size={16} aria-hidden="true" />
            Send feedback
          </Button>
        </form>
      </div>
    </SectionCard>
  );
}
