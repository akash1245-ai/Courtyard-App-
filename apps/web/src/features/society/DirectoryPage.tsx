import { Building2, Users } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/ui/EmptyState";
import { ErrorPanel } from "@/ui/ErrorPanel";
import { LoadingSkeleton } from "@/ui/LoadingSkeleton";
import { PageHeading } from "@/ui/PageHeading";
import { SectionCard } from "@/ui/SectionCard";
import { StatusBadge } from "@/ui/StatusBadge";
import { Tabs } from "@/ui/Tabs";
import { AddResidentForm } from "./AddResidentForm";
import { AddStaffForm } from "./AddStaffForm";
import { useAllFlats, useBlocks, useResidents, useStaff } from "./hooks";
import { ResidentRow } from "./ResidentRow";
import styles from "./society.module.css";

type DirectoryTab = "residents" | "staff";

export function DirectoryPage() {
  const [activeTab, setActiveTab] = useState<DirectoryTab>("residents");

  const blocksQuery = useBlocks();
  const flatsQuery = useAllFlats();
  const residentsQuery = useResidents();
  const staffQuery = useStaff();

  const blocks = blocksQuery.data?.items ?? [];
  const flats = flatsQuery.data?.items ?? [];
  const residents = residentsQuery.data?.items ?? [];
  const staff = staffQuery.data?.items ?? [];

  const flatsByBlock = (blockId: string) => flats.filter((f) => f.blockId === blockId);

  const flatLabel = (flatId: string | null | undefined): string => {
    if (!flatId) return "—";
    const flat = flats.find((f) => f.id === flatId);
    if (!flat) return "Unknown flat";
    const block = blocks.find((b) => b.id === flat.blockId);
    return block ? `${block.name} / ${flat.label}` : flat.label;
  };

  const residentsContent = (
    <div className={styles.section}>
      {residentsQuery.isPending ? (
        <LoadingSkeleton rows={4} />
      ) : residentsQuery.isError ? (
        <ErrorPanel
          message={residentsQuery.error.message}
          onRetry={() => residentsQuery.refetch()}
        />
      ) : (
        <>
          {residents.length === 0 ? (
            <EmptyState
              icon={<Users size={28} />}
              title="No residents yet"
              description="Add residents to give them access to the society."
            />
          ) : (
            <ul className={styles.list}>
              {residents.map((resident) => (
                <ResidentRow
                  key={resident.id}
                  resident={resident}
                  blocks={blocks}
                  flatsByBlock={flatsByBlock}
                  flatLabel={flatLabel}
                />
              ))}
            </ul>
          )}
          <AddResidentForm blocks={blocks} flatsByBlock={flatsByBlock} />
        </>
      )}
    </div>
  );

  const staffContent = (
    <div className={styles.section}>
      {staffQuery.isPending ? (
        <LoadingSkeleton rows={4} />
      ) : staffQuery.isError ? (
        <ErrorPanel message={staffQuery.error.message} onRetry={() => staffQuery.refetch()} />
      ) : (
        <>
          {staff.length === 0 ? (
            <EmptyState
              icon={<Building2 size={28} />}
              title="No staff yet"
              description="Add staff members so they can be assigned to complaints."
            />
          ) : (
            <ul className={styles.list}>
              {staff.map((member) => (
                <li key={member.id} className={styles.listItem}>
                  <div className={styles.listItemInfo}>
                    <span className={styles.listItemName}>{member.name}</span>
                    <span className={styles.listItemMeta}>{member.trade}</span>
                  </div>
                  <StatusBadge tone={member.active ? "success" : "neutral"}>
                    {member.active ? "Active" : "Inactive"}
                  </StatusBadge>
                </li>
              ))}
            </ul>
          )}
          <AddStaffForm />
        </>
      )}
    </div>
  );

  return (
    <div className={styles.page}>
      <PageHeading title="Directory" description="Manage residents and staff for the society." />
      <SectionCard>
        <Tabs
          ariaLabel="Directory sections"
          activeId={activeTab}
          onChange={(id) => setActiveTab(id as DirectoryTab)}
          items={[
            {
              id: "residents",
              label: "Residents",
              count: residents.length,
              content: residentsContent,
            },
            {
              id: "staff",
              label: "Staff",
              count: staff.length,
              content: staffContent,
            },
          ]}
        />
      </SectionCard>
    </div>
  );
}
