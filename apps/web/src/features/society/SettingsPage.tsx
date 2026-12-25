import { Building2 } from "lucide-react";
import { useSociety } from "@/shared/society";
import { EmptyState } from "@/ui/EmptyState";
import { ErrorPanel } from "@/ui/ErrorPanel";
import { LoadingSkeleton } from "@/ui/LoadingSkeleton";
import { PageHeading } from "@/ui/PageHeading";
import { SectionCard } from "@/ui/SectionCard";
import { AddBlockForm } from "./AddBlockForm";
import { AddFlatForm } from "./AddFlatForm";
import { useAllFlats, useBlocks } from "./hooks";
import { SocietyProfileForm } from "./SocietyProfileForm";
import styles from "./society.module.css";

export function SettingsPage() {
  const societyQuery = useSociety();
  const blocksQuery = useBlocks();
  const flatsQuery = useAllFlats();

  const society = societyQuery.data;
  const blocks = blocksQuery.data?.items ?? [];
  const flats = flatsQuery.data?.items ?? [];

  // Group flats by block for display
  const flatsByBlock = (blockId: string) => flats.filter((f) => f.blockId === blockId);

  return (
    <div className={styles.page}>
      <PageHeading title="Settings" description="Manage society profile, blocks and flats." />

      {societyQuery.isPending ? (
        <SectionCard>
          <LoadingSkeleton rows={3} />
        </SectionCard>
      ) : societyQuery.isError ? (
        <SectionCard>
          <ErrorPanel message={societyQuery.error.message} onRetry={() => societyQuery.refetch()} />
        </SectionCard>
      ) : society ? (
        <SectionCard>
          <SocietyProfileForm society={society} />
        </SectionCard>
      ) : null}

      <SectionCard>
        <div className={styles.section}>
          <h2 className={styles.sectionTitle}>Blocks</h2>
          <p className={styles.sectionDescription}>
            Add blocks to organise flats within the society.
          </p>
          {blocksQuery.isPending ? (
            <LoadingSkeleton rows={2} />
          ) : blocksQuery.isError ? (
            <ErrorPanel message={blocksQuery.error.message} onRetry={() => blocksQuery.refetch()} />
          ) : blocks.length === 0 ? (
            <EmptyState
              icon={<Building2 size={28} />}
              title="No blocks yet"
              description="Add your first block to start adding flats."
            />
          ) : (
            <ul className={styles.list}>
              {blocks.map((block) => (
                <li key={block.id} className={styles.listItem}>
                  <div className={styles.listItemInfo}>
                    <span className={styles.listItemName}>{block.name}</span>
                    <span className={styles.listItemMeta}>
                      {flatsByBlock(block.id).length} flat
                      {flatsByBlock(block.id).length !== 1 ? "s" : ""}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <AddBlockForm />
        </div>
      </SectionCard>

      <SectionCard>
        <div className={styles.section}>
          <h2 className={styles.sectionTitle}>Flats</h2>
          <p className={styles.sectionDescription}>
            Add flats within each block. Residents are assigned to flats.
          </p>
          {flatsQuery.isPending ? (
            <LoadingSkeleton rows={2} />
          ) : flatsQuery.isError ? (
            <ErrorPanel message={flatsQuery.error.message} onRetry={() => flatsQuery.refetch()} />
          ) : flats.length === 0 ? (
            <EmptyState
              icon={<Building2 size={28} />}
              title="No flats yet"
              description="Add flats to blocks so residents can be assigned."
            />
          ) : (
            <ul className={styles.list}>
              {blocks.map((block) => {
                const blockFlats = flatsByBlock(block.id);
                if (blockFlats.length === 0) return null;
                return (
                  <li key={block.id} className={styles.listItem}>
                    <div className={styles.listItemInfo}>
                      <span className={styles.listItemName}>{block.name}</span>
                      <span className={styles.listItemMeta}>
                        {blockFlats.map((f) => f.label).join(", ")}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <AddFlatForm blocks={blocks} />
        </div>
      </SectionCard>
    </div>
  );
}
