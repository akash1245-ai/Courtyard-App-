import type { NoticeTopic } from "@courtyard/contracts";
import { NOTICE_TOPIC_LABELS } from "@courtyard/contracts";
import type { StatusTone } from "@/ui/StatusBadge";
import type { Block, Notice } from "./types";

/** Human label for a notice category. */
export function topicLabel(topic: NoticeTopic): string {
  return NOTICE_TOPIC_LABELS[topic];
}

/** Badge tone for a notice category — emergency stands out. */
export function topicTone(topic: NoticeTopic): StatusTone {
  switch (topic) {
    case "emergency":
      return "danger";
    case "maintenance":
      return "pending";
    case "events":
      return "info";
    case "general":
      return "neutral";
  }
}

export function isEmergency(notice: Notice): boolean {
  return notice.category === "emergency";
}

export function isDraft(notice: Notice): boolean {
  return notice.publishedAt === undefined;
}

export function isUnread(notice: Notice): boolean {
  return notice.read === false;
}

/** Audience summary: "All residents" or the selected block names. */
export function audienceLabel(notice: Notice, blocks: Block[] | undefined): string {
  if (notice.audience === "all") return "All residents";
  const names = notice.blockIds.map(
    (id) => blocks?.find((b) => b.id === id)?.name ?? id.slice(0, 8),
  );
  return names.length > 0 ? names.join(", ") : "No blocks selected";
}

/** Human file size, e.g. "1.4 MB". */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}
