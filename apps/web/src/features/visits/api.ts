import { api, getCsrfToken, unwrap } from "@/shared/api/client";
import type {
  BlockPage,
  FlatPage,
  InviteInput,
  Visit,
  VisitListFilters,
  VisitPage,
  WalkInInput,
} from "./types";

function csrfHeader(): { "X-CSRF-Token": string } {
  return { "X-CSRF-Token": getCsrfToken() ?? "" };
}

/** GET /visits — list visits with optional filters. */
export async function listVisits(filters: VisitListFilters): Promise<VisitPage> {
  return unwrap(
    api.GET("/visits", {
      params: {
        query: {
          flatId: filters.flatId,
          from: filters.from,
          before: filters.before,
          status: filters.status,
          search: filters.search,
          cursor: filters.cursor,
          limit: filters.limit,
        },
      },
    }),
  );
}

/** GET /visits/{id} — single visit detail. */
export async function getVisit(id: string): Promise<Visit> {
  return unwrap(api.GET("/visits/{id}", { params: { path: { id } } }));
}

/** POST /visits/invites — resident creates an invite. */
export async function createInvite(input: InviteInput, idempotencyKey: string): Promise<Visit> {
  return unwrap(
    api.POST("/visits/invites", {
      params: {
        header: { ...csrfHeader(), "Idempotency-Key": idempotencyKey },
      },
      body: input,
    }),
  );
}

/** POST /visits/walk-ins — security records a walk-in. */
export async function createWalkIn(input: WalkInInput, idempotencyKey: string): Promise<Visit> {
  return unwrap(
    api.POST("/visits/walk-ins", {
      params: {
        header: { ...csrfHeader(), "Idempotency-Key": idempotencyKey },
      },
      body: input,
    }),
  );
}

/** POST /visits/{id}/approve — resident approves a pending visit. */
export async function approveVisit(id: string, version: number): Promise<Visit> {
  return unwrap(
    api.POST("/visits/{id}/approve", {
      params: { header: csrfHeader(), path: { id } },
      body: { version },
    }),
  );
}

/** POST /visits/{id}/reject — resident rejects a pending visit. */
export async function rejectVisit(id: string, version: number): Promise<Visit> {
  return unwrap(
    api.POST("/visits/{id}/reject", {
      params: { header: csrfHeader(), path: { id } },
      body: { version },
    }),
  );
}

/** POST /visits/{id}/enter — security confirms entry. */
export async function enterVisit(id: string, version: number): Promise<Visit> {
  return unwrap(
    api.POST("/visits/{id}/enter", {
      params: { header: csrfHeader(), path: { id } },
      body: { version },
    }),
  );
}

/** POST /visits/{id}/exit — security records exit. */
export async function exitVisit(id: string, version: number): Promise<Visit> {
  return unwrap(
    api.POST("/visits/{id}/exit", {
      params: { header: csrfHeader(), path: { id } },
      body: { version },
    }),
  );
}

/** GET /blocks — list society blocks (for walk-in flat picker). */
export async function listBlocks(): Promise<BlockPage> {
  return unwrap(api.GET("/blocks", { params: { query: { limit: 100 } } }));
}

/** GET /flats?blockId= — list flats in a block (for walk-in flat picker). */
export async function listFlats(blockId: string): Promise<FlatPage> {
  return unwrap(api.GET("/flats", { params: { query: { blockId, limit: 100 } } }));
}
