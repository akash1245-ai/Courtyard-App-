import { api, getCsrfToken, unwrap } from "@/shared/api/client";
import type {
  Block,
  BlockPage,
  CreateBlockInput,
  CreateFlatInput,
  CreateResidentInput,
  CreateStaffInput,
  Flat,
  FlatPage,
  Resident,
  ResidentPage,
  Society,
  Staff,
  StaffPage,
  UpdateResidentInput,
  UpdateSocietyInput,
} from "./types";

function csrfHeader(): { "X-CSRF-Token": string } {
  return { "X-CSRF-Token": getCsrfToken() ?? "" };
}

// ---------------------------------------------------------------------------
// Society
// ---------------------------------------------------------------------------

/** PATCH /society — admin updates society name and address. */
export async function updateSociety(input: UpdateSocietyInput): Promise<Society> {
  return unwrap(
    api.PATCH("/society", {
      params: { header: csrfHeader() },
      body: input,
    }),
  );
}

// ---------------------------------------------------------------------------
// Blocks
// ---------------------------------------------------------------------------

/** GET /blocks — list all blocks in the society. */
export async function listBlocks(cursor?: string): Promise<BlockPage> {
  return unwrap(api.GET("/blocks", { params: { query: { cursor, limit: 100 } } }));
}

/** POST /blocks — admin adds a block. */
export async function createBlock(input: CreateBlockInput): Promise<Block> {
  return unwrap(
    api.POST("/blocks", {
      params: { header: csrfHeader() },
      body: input,
    }),
  );
}

// ---------------------------------------------------------------------------
// Flats
// ---------------------------------------------------------------------------

/** GET /flats — list flats, optionally filtered by block. */
export async function listFlats(blockId?: string, cursor?: string): Promise<FlatPage> {
  return unwrap(api.GET("/flats", { params: { query: { blockId, cursor, limit: 100 } } }));
}

/** POST /flats — admin adds a flat to a block. */
export async function createFlat(input: CreateFlatInput): Promise<Flat> {
  return unwrap(
    api.POST("/flats", {
      params: { header: csrfHeader() },
      body: input,
    }),
  );
}

// ---------------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------------

/** GET /staff — admin lists staff. */
export async function listStaff(cursor?: string): Promise<StaffPage> {
  return unwrap(api.GET("/staff", { params: { query: { cursor, limit: 100 } } }));
}

/** POST /staff — admin adds a staff member. */
export async function createStaff(input: CreateStaffInput): Promise<Staff> {
  return unwrap(
    api.POST("/staff", {
      params: { header: csrfHeader() },
      body: input,
    }),
  );
}

// ---------------------------------------------------------------------------
// Residents
// ---------------------------------------------------------------------------

/** GET /residents — admin lists residents. */
export async function listResidents(cursor?: string): Promise<ResidentPage> {
  return unwrap(api.GET("/residents", { params: { query: { cursor, limit: 100 } } }));
}

/** POST /residents — admin adds a resident with an initial password. */
export async function createResident(input: CreateResidentInput): Promise<Resident> {
  return unwrap(
    api.POST("/residents", {
      params: { header: csrfHeader() },
      body: input,
    }),
  );
}

/** PATCH /residents/{id} — admin edits name, moves flat, or deactivates/reactivates. */
export async function updateResident(id: string, input: UpdateResidentInput): Promise<Resident> {
  return unwrap(
    api.PATCH("/residents/{id}", {
      params: { header: csrfHeader(), path: { id } },
      body: input,
    }),
  );
}
