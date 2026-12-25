import { ShieldX } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "./Button";
import { EmptyState } from "./EmptyState";

export interface PermissionDeniedProps {
  /** Where to send the user back to. */
  homePath?: string;
}

export function PermissionDenied({ homePath = "/" }: PermissionDeniedProps) {
  return (
    <EmptyState
      icon={<ShieldX size={28} />}
      title="You don't have access to this page"
      description="Your role doesn't include this area. If you think this is a mistake, contact your society admin."
      action={
        <Link to={homePath}>
          <Button variant="secondary">Back to home</Button>
        </Link>
      }
    />
  );
}
