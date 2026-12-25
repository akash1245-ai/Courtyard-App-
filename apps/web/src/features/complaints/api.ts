import { api, apiMultipart, getCsrfToken, unwrap } from "@/shared/api/client";
import type {
  Complaint,
  ComplaintListFilters,
  ComplaintNextStatus,
  ComplaintPage,
  ComplaintPriority,
  ComplaintUpdateKind,
  CreateComplaintInput,
  StaffPage,
} from "./types";

function csrfHeader(): { "X-CSRF-Token": string } {
  return { "X-CSRF-Token": getCsrfToken() ?? "" };
}

/** GET /complaints — list complaints in the current user's scope. */
export async function listComplaints(filters: ComplaintListFilters): Promise<ComplaintPage> {
  return unwrap(
    api.GET("/complaints", {
      params: {
        query: {
          category: filters.category,
          status: filters.status,
          priority: filters.priority,
          cursor: filters.cursor,
          limit: filters.limit,
        },
      },
    }),
  );
}

/** GET /complaints/{id} — complaint detail with files and chronological updates. */
export async function getComplaint(id: string): Promise<Complaint> {
  return unwrap(api.GET("/complaints/{id}", { params: { path: { id } } }));
}

/** POST /complaints — resident reports an issue with an optional JPEG/PNG image. */
export async function createComplaint(
  input: CreateComplaintInput,
  idempotencyKey: string,
): Promise<Complaint> {
  const body = new FormData();
  body.append("category", input.category);
  body.append("description", input.description);
  if (input.image) body.append("image", input.image);
  return apiMultipart<Complaint>("/complaints", body, { idempotencyKey });
}

/** POST /complaints/{id}/assign — admin assigns or reassigns active staff. */
export async function assignComplaint(
  id: string,
  version: number,
  staffId: string,
): Promise<Complaint> {
  return unwrap(
    api.POST("/complaints/{id}/assign", {
      params: { header: csrfHeader(), path: { id } },
      body: { version, staffId },
    }),
  );
}

/** POST /complaints/{id}/priority — admin changes triage priority. */
export async function updateComplaintPriority(
  id: string,
  version: number,
  priority: ComplaintPriority,
): Promise<Complaint> {
  return unwrap(
    api.POST("/complaints/{id}/priority", {
      params: { header: csrfHeader(), path: { id } },
      body: { version, priority },
    }),
  );
}

/** POST /complaints/{id}/status — admin performs the single valid next transition. */
export async function updateComplaintStatus(
  id: string,
  version: number,
  status: ComplaintNextStatus,
  resolution?: string,
): Promise<Complaint> {
  return unwrap(
    api.POST("/complaints/{id}/status", {
      params: { header: csrfHeader(), path: { id } },
      body: {
        version,
        status,
        ...(resolution === undefined ? {} : { resolution }),
      },
    }),
  );
}

/** POST /complaints/{id}/comments — add a comment or resident feedback. */
export async function addComplaintUpdate(
  id: string,
  version: number,
  kind: ComplaintUpdateKind,
  body: string,
): Promise<Complaint> {
  return unwrap(
    api.POST("/complaints/{id}/comments", {
      params: { header: csrfHeader(), path: { id } },
      body: { version, kind, body },
    }),
  );
}

/** GET /staff — follow cursors so every assignable staff member is available. */
export async function listStaff(): Promise<StaffPage> {
  const items: StaffPage["items"] = [];
  let cursor: string | undefined;
  do {
    const page = await unwrap(api.GET("/staff", { params: { query: { cursor, limit: 100 } } }));
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return { items };
}
