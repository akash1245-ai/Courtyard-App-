import { LIMITS, plainText } from "@courtyard/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRightLeft, Pencil, UserCheck, UserX } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ApiError } from "@/shared/api/client";
import { applyServerErrors } from "@/shared/validation";
import { Button } from "@/ui/Button";
import { ConfirmDialog } from "@/ui/ConfirmDialog";
import { FormField } from "@/ui/FormField";
import { InlineNotice } from "@/ui/InlineNotice";
import { useAnnouncer } from "@/ui/LiveRegion";
import { StatusBadge } from "@/ui/StatusBadge";
import { useUpdateResident } from "./hooks";
import styles from "./society.module.css";
import type { Block, Flat, Resident } from "./types";

type EditMode = "none" | "name" | "move";

const nameSchema = z.object({
  name: plainText(LIMITS.nameMin, LIMITS.nameMax),
});

type NameFormValues = z.infer<typeof nameSchema>;

interface ResidentRowProps {
  resident: Resident;
  blocks: Block[];
  flatsByBlock: (blockId: string) => Flat[];
  flatLabel: (flatId: string | null | undefined) => string;
}

export function ResidentRow({ resident, blocks, flatsByBlock, flatLabel }: ResidentRowProps) {
  const { announce } = useAnnouncer();
  const updateMutation = useUpdateResident();
  const [editMode, setEditMode] = useState<EditMode>("none");
  const [serverError, setServerError] = useState<string | null>(null);

  // Move state
  const [moveBlockId, setMoveBlockId] = useState<string>("");
  const [moveFlatId, setMoveFlatId] = useState<string>("");
  const [confirmMove, setConfirmMove] = useState(false);

  // Deactivate/reactivate confirmation
  const [confirmToggleActive, setConfirmToggleActive] = useState(false);

  // Name edit form
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<NameFormValues>({
    resolver: zodResolver(nameSchema),
    defaultValues: { name: resident.name },
  });

  const pending = isSubmitting || updateMutation.isPending;
  const availableFlats = moveBlockId ? flatsByBlock(moveBlockId) : [];
  const selectedFlat = availableFlats.find((f) => f.id === moveFlatId);

  const closeEdit = () => {
    setEditMode("none");
    setServerError(null);
    setMoveBlockId("");
    setMoveFlatId("");
    reset({ name: resident.name });
  };

  const handleNameSave = async (values: NameFormValues) => {
    setServerError(null);
    try {
      await updateMutation.mutateAsync({
        id: resident.id,
        input: {
          version: resident.version,
          name: values.name,
          flatId: resident.flatId ?? "",
          active: resident.active,
        },
      });
      announce("Resident name updated.");
      closeEdit();
    } catch (error) {
      if (error instanceof ApiError) {
        applyServerErrors(error, setError);
        if (error.fields.length === 0) setServerError(error.message);
      } else {
        setServerError("An unexpected error occurred. Please try again.");
      }
    }
  };

  const handleConfirmMove = async () => {
    if (!moveFlatId) return;
    setServerError(null);
    try {
      await updateMutation.mutateAsync({
        id: resident.id,
        input: {
          version: resident.version,
          name: resident.name,
          flatId: moveFlatId,
          active: resident.active,
        },
      });
      announce(`Resident moved to ${selectedFlat?.label ?? "new flat"}.`);
      setConfirmMove(false);
      closeEdit();
    } catch (error) {
      setConfirmMove(false);
      if (error instanceof ApiError) {
        setServerError(error.message);
      } else {
        setServerError("An unexpected error occurred. Please try again.");
      }
    }
  };

  const handleConfirmToggleActive = async () => {
    setServerError(null);
    try {
      await updateMutation.mutateAsync({
        id: resident.id,
        input: {
          version: resident.version,
          name: resident.name,
          flatId: resident.flatId ?? "",
          active: !resident.active,
        },
      });
      announce(resident.active ? "Resident deactivated." : "Resident reactivated.");
      setConfirmToggleActive(false);
    } catch (error) {
      setConfirmToggleActive(false);
      if (error instanceof ApiError) {
        setServerError(error.message);
      } else {
        setServerError("An unexpected error occurred. Please try again.");
      }
    }
  };

  return (
    <li className={styles.residentCard}>
      <div className={styles.residentCardHeader}>
        <div className={styles.residentCardInfo}>
          <p className={styles.residentCardName}>{resident.name}</p>
          <p className={styles.residentCardMeta}>{resident.email}</p>
          <p className={styles.residentCardMeta}>Flat: {flatLabel(resident.flatId)}</p>
        </div>
        <StatusBadge tone={resident.active ? "success" : "neutral"}>
          {resident.active ? "Active" : "Inactive"}
        </StatusBadge>
      </div>

      {serverError ? <InlineNotice tone="danger">{serverError}</InlineNotice> : null}

      {editMode === "none" ? (
        <div className={styles.residentCardActions}>
          <Button
            variant="secondary"
            onClick={() => {
              setEditMode("name");
              setServerError(null);
            }}
            disabled={pending}
          >
            <Pencil size={14} aria-hidden="true" />
            Edit name
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setEditMode("move");
              setServerError(null);
            }}
            disabled={pending || !resident.active}
          >
            <ArrowRightLeft size={14} aria-hidden="true" />
            Move
          </Button>
          {resident.active ? (
            <Button
              variant="danger"
              onClick={() => setConfirmToggleActive(true)}
              disabled={pending}
            >
              <UserX size={14} aria-hidden="true" />
              Deactivate
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={() => setConfirmToggleActive(true)}
              disabled={pending}
            >
              <UserCheck size={14} aria-hidden="true" />
              Reactivate
            </Button>
          )}
        </div>
      ) : null}

      {editMode === "name" ? (
        <div className={styles.residentEditPanel}>
          <form onSubmit={handleSubmit(handleNameSave)} noValidate>
            <div className={styles.inlineForm}>
              <div className={styles.inlineFormField}>
                <FormField
                  label="Name"
                  htmlFor={`resident-name-${resident.id}`}
                  error={errors.name?.message}
                >
                  <input
                    id={`resident-name-${resident.id}`}
                    className="input"
                    aria-invalid={Boolean(errors.name)}
                    {...register("name")}
                  />
                </FormField>
              </div>
              <Button type="submit" variant="primary" loading={pending} disabled={pending}>
                Save
              </Button>
              <Button type="button" variant="ghost" onClick={closeEdit} disabled={pending}>
                Cancel
              </Button>
            </div>
          </form>
        </div>
      ) : null}

      {editMode === "move" ? (
        <div className={styles.residentEditPanel}>
          <div className={styles.inlineForm}>
            <div className={styles.inlineFormField}>
              <FormField label="New block" htmlFor={`move-block-${resident.id}`}>
                <select
                  id={`move-block-${resident.id}`}
                  className="select"
                  value={moveBlockId}
                  onChange={(e) => {
                    setMoveBlockId(e.target.value);
                    setMoveFlatId("");
                  }}
                >
                  <option value="">Select a block</option>
                  {blocks.map((block) => (
                    <option key={block.id} value={block.id}>
                      {block.name}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
            <div className={styles.inlineFormField}>
              <FormField label="New flat" htmlFor={`move-flat-${resident.id}`}>
                <select
                  id={`move-flat-${resident.id}`}
                  className="select"
                  value={moveFlatId}
                  disabled={!moveBlockId}
                  onChange={(e) => setMoveFlatId(e.target.value)}
                >
                  <option value="">{moveBlockId ? "Select a flat" : "Select a block first"}</option>
                  {availableFlats.map((flat) => (
                    <option key={flat.id} value={flat.id}>
                      {flat.label}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
            <Button
              variant="primary"
              onClick={() => setConfirmMove(true)}
              disabled={pending || !moveFlatId}
            >
              Review move
            </Button>
            <Button variant="ghost" onClick={closeEdit} disabled={pending}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmMove}
        onOpenChange={setConfirmMove}
        title="Confirm move"
        description={
          "Move " +
          resident.name +
          " to flat " +
          (selectedFlat?.label ?? "") +
          "? " +
          "Their existing sessions will be revoked and pending invites expired."
        }
        confirmLabel="Move resident"
        tone="primary"
        onConfirm={handleConfirmMove}
        pending={pending}
      />

      <ConfirmDialog
        open={confirmToggleActive}
        onOpenChange={setConfirmToggleActive}
        title={resident.active ? "Deactivate resident" : "Reactivate resident"}
        description={
          resident.active
            ? "Deactivate " +
              resident.name +
              "? They will lose access immediately and their sessions will be revoked."
            : `Reactivate ${resident.name}? They will regain access to their flat.`
        }
        confirmLabel={resident.active ? "Deactivate" : "Reactivate"}
        tone={resident.active ? "danger" : "primary"}
        onConfirm={handleConfirmToggleActive}
        pending={pending}
      />
    </li>
  );
}
