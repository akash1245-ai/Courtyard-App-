export const ROLES = ["admin", "resident", "security"] as const;
export type Role = (typeof ROLES)[number];

export const VISIT_SOURCES = ["invite", "walk_in"] as const;
export type VisitSource = (typeof VISIT_SOURCES)[number];

export const VISIT_STATES = [
  "pending",
  "approved",
  "rejected",
  "expired",
  "inside",
  "exited",
] as const;
export type VisitState = (typeof VISIT_STATES)[number];

export const COMPLAINT_CATEGORIES = [
  "plumbing",
  "electrical",
  "security",
  "housekeeping",
  "maintenance",
] as const;
export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

export const COMPLAINT_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type ComplaintPriority = (typeof COMPLAINT_PRIORITIES)[number];

export const COMPLAINT_STATES = ["open", "assigned", "in_progress", "resolved", "closed"] as const;
export type ComplaintState = (typeof COMPLAINT_STATES)[number];

export const NOTICE_TOPICS = ["general", "maintenance", "events", "emergency"] as const;
export type NoticeTopic = (typeof NOTICE_TOPICS)[number];

export const NOTICE_AUDIENCES = ["all", "blocks"] as const;
export type NoticeAudience = (typeof NOTICE_AUDIENCES)[number];

/** Visit validity: an approved visit may be admitted from 30 minutes before expected time. */
export const VISIT_WINDOW_MINUTES_BEFORE = 30;
/** Invitations expire 2 hours after the expected time. */
export const VISIT_INVITE_VALID_HOURS = 2;
/** Walk-in requests stay pending (and valid after approval) for 10 minutes. */
export const VISIT_WALKIN_PENDING_MINUTES = 10;
/** Invitations may be scheduled up to 90 days ahead. */
export const VISIT_MAX_DAYS_AHEAD = 90;

export const IDEMPOTENCY_TTL_HOURS = 24;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_MULTIPART_BYTES = 16 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 20_000_000;
export const MAX_NOTICE_FILES = 3;
export const MAX_JSON_BYTES = 64 * 1024;
export const DEFAULT_SESSION_HOURS = 8;

export const LIMITS = {
  nameMin: 1,
  nameMax: 100,
  labelMin: 1,
  labelMax: 40,
  addressMin: 1,
  addressMax: 300,
  tradeMin: 1,
  tradeMax: 60,
  passwordMin: 12,
  passwordMax: 128,
  emailMax: 254,
  visitorNameMin: 1,
  visitorNameMax: 100,
  purposeMin: 2,
  purposeMax: 160,
  complaintDescriptionMin: 10,
  complaintDescriptionMax: 3000,
  resolutionMin: 5,
  resolutionMax: 2000,
  commentMin: 1,
  commentMax: 1000,
  feedbackMin: 1,
  feedbackMax: 1000,
  noticeTitleMin: 3,
  noticeTitleMax: 120,
  noticeBodyMin: 5,
  noticeBodyMax: 5000,
  defaultPageSize: 20,
  maxPageSize: 100,
  filenameMax: 200,
} as const;

export const VISIT_STATUS_LABELS: Record<VisitState, string> = {
  pending: "Waiting for resident",
  approved: "Approved",
  rejected: "Rejected",
  expired: "Expired",
  inside: "Inside",
  exited: "Exited",
};

export const COMPLAINT_STATE_LABELS: Record<ComplaintState, string> = {
  open: "Open",
  assigned: "Assigned",
  in_progress: "In progress",
  resolved: "Resolved",
  closed: "Closed",
};

export const COMPLAINT_CATEGORY_LABELS: Record<ComplaintCategory, string> = {
  plumbing: "Plumbing",
  electrical: "Electrical",
  security: "Security",
  housekeeping: "Housekeeping",
  maintenance: "Maintenance",
};

export const COMPLAINT_PRIORITY_LABELS: Record<ComplaintPriority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

export const NOTICE_TOPIC_LABELS: Record<NoticeTopic, string> = {
  general: "General",
  maintenance: "Maintenance",
  events: "Events",
  emergency: "Emergency",
};

export const ERROR_CODES = {
  AUTH_REQUIRED: "AUTH_REQUIRED",
  SESSION_EXPIRED: "SESSION_EXPIRED",
  FORBIDDEN: "FORBIDDEN",
  CSRF_INVALID: "CSRF_INVALID",
  ORIGIN_MISMATCH: "ORIGIN_MISMATCH",
  NOT_FOUND: "NOT_FOUND",
  BAD_REQUEST: "BAD_REQUEST",
  VALIDATION_FAILED: "VALIDATION_FAILED",
  INVALID_CURSOR: "INVALID_CURSOR",
  VERSION_CONFLICT: "VERSION_CONFLICT",
  INVALID_TRANSITION: "INVALID_TRANSITION",
  IDEMPOTENCY_CONFLICT: "IDEMPOTENCY_CONFLICT",
  DUPLICATE_RECORD: "DUPLICATE_RECORD",
  VISIT_EXPIRED: "VISIT_EXPIRED",
  VISIT_NOT_YET_VALID: "VISIT_NOT_YET_VALID",
  FLAT_UNOCCUPIED: "FLAT_UNOCCUPIED",
  LAST_OCCUPANT_INSIDE: "LAST_OCCUPANT_INSIDE",
  COMPLAINT_CLOSED: "COMPLAINT_CLOSED",
  FEEDBACK_NOT_ALLOWED: "FEEDBACK_NOT_ALLOWED",
  NOTICE_ALREADY_PUBLISHED: "NOTICE_ALREADY_PUBLISHED",
  PAYLOAD_TOO_LARGE: "PAYLOAD_TOO_LARGE",
  FILE_TOO_LARGE: "FILE_TOO_LARGE",
  UNSUPPORTED_MEDIA_TYPE: "UNSUPPORTED_MEDIA_TYPE",
  FILE_TYPE_UNSUPPORTED: "FILE_TYPE_UNSUPPORTED",
  INVALID_FILE: "INVALID_FILE",
  RATE_LIMITED: "RATE_LIMITED",
  INTERNAL_ERROR: "INTERNAL_ERROR",
  SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
