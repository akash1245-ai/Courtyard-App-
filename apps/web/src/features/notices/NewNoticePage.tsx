import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/ui/Button";
import { PageHeading } from "@/ui/PageHeading";
import { SectionCard } from "@/ui/SectionCard";
import { NoticeForm } from "./NoticeForm";
import styles from "./notices.module.css";

export function NewNoticePage() {
  return (
    <div className={styles.page}>
      <Link to="/notices">
        <Button variant="ghost">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to notices
        </Button>
      </Link>
      <PageHeading
        title="New notice"
        description="Compose the notice, save a draft, then review the audience and publish."
      />
      <SectionCard>
        <NoticeForm />
      </SectionCard>
    </div>
  );
}
