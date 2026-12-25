import { Compass } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "./Button";
import { EmptyState } from "./EmptyState";

export interface NotFoundProps {
  homePath?: string;
}

export function NotFound({ homePath = "/" }: NotFoundProps) {
  return (
    <EmptyState
      icon={<Compass size={28} />}
      title="Page not found"
      description="The page you're looking for doesn't exist or may have moved."
      action={
        <Link to={homePath}>
          <Button variant="secondary">Back to home</Button>
        </Link>
      }
    />
  );
}
