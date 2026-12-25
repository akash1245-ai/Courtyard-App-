import { type Request, Router } from "express";
import type { ZodType } from "zod";
import { requireRole } from "../../middleware/auth";
import { getAuth } from "../../middleware/context";
import { requestFingerprint, sha256Hex } from "../../platform/crypto";
import { withTransaction } from "../../platform/db";
import { forbidden, unsupportedMedia } from "../../platform/errors";
import { parseMultipart } from "../../platform/multipart";
import {
  parseBody,
  parseIdempotencyKey,
  parseQuery,
  parseRecord,
  parseUuidParam,
} from "../../platform/validate";
import type { AppDeps } from "../../types/auth";
import { validateUpload } from "../files/upload-validation";
import { currentSession } from "../identity/session";
import { changeComplaint, createComplaint } from "./commands";
import {
  assignmentSchema,
  type ComplaintChange,
  commentSchema,
  complaintFormSchema,
  complaintQuerySchema,
  prioritySchema,
  statusSchema,
} from "./inputs";
import { getComplaint, listComplaints } from "./queries";

const COMPLAINT_PARTIES = ["admin", "resident"] as const;

function parseCommand<T>(req: Request, schema: ZodType<T>): T {
  if (!req.is(["application/json", "application/*+json"])) throw unsupportedMedia("Expected JSON.");
  return parseBody(req, schema);
}

/** Mount complaint reads and commands behind the app's authentication and CSRF middleware. */
export function createComplaintsRouter(deps: AppDeps): Router {
  const router = Router();

  router.get("/complaints", requireRole(...COMPLAINT_PARTIES), async (req, res) => {
    const query = parseQuery(req, complaintQuerySchema);
    const page = await withTransaction(deps.pool, async (client) => {
      const { user } = await currentSession(client, deps, req);
      if (user.role !== "admin" && user.role !== "resident") throw forbidden();
      return listComplaints(client, user, query);
    });
    res.json(page);
  });

  router.get("/complaints/:id", requireRole(...COMPLAINT_PARTIES), async (req, res) => {
    const id = parseUuidParam(req);
    const complaint = await withTransaction(deps.pool, async (client) => {
      const { user } = await currentSession(client, deps, req);
      if (user.role !== "admin" && user.role !== "resident") throw forbidden();
      return getComplaint(client, user, id);
    });
    res.json(complaint);
  });

  router.post("/complaints", requireRole("resident"), async (req, res) => {
    const key = parseIdempotencyKey(req);
    const { fields, files } = await parseMultipart(req, {
      allowedFields: ["category", "description"],
      fileFields: { image: { maxCount: 1 } },
    });
    const form = parseRecord(complaintFormSchema, fields);
    const upload = files[0];
    const digest = upload && sha256Hex(upload.data);
    const image = upload
      ? await validateUpload(upload, {
          allowPdf: false,
          production: deps.config.nodeEnv === "production",
        })
      : undefined;
    const fingerprint = requestFingerprint("complaint.create", {
      ...form,
      ...(image && { image: { digest, filename: image.filename, mimetype: image.mimetype } }),
    });
    const complaint = await withTransaction(deps.pool, async (client) => {
      // Match the lock order of the other create commands before taking actor/session locks.
      const auth = getAuth(req);
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
        `idem:${auth.user.id}:${key}`,
      ]);
      const { user } = await currentSession(client, deps, req, { role: "resident" });
      return createComplaint(
        { client, actor: user, requestId: req.requestId, clock: deps.clock },
        form,
        key,
        fingerprint,
        image,
      );
    });
    res.json(complaint);
  });

  async function applyChange(req: Request, change: ComplaintChange) {
    const id = parseUuidParam(req);
    return withTransaction(deps.pool, async (client) => {
      const role =
        change.kind === "feedback" ? "resident" : change.kind === "comment" ? undefined : "admin";
      const { user } = await currentSession(client, deps, req, role ? { role } : {});
      if (user.role !== "admin" && user.role !== "resident") throw forbidden();
      return changeComplaint(
        { client, actor: user, requestId: req.requestId, clock: deps.clock },
        id,
        change,
      );
    });
  }

  router.post("/complaints/:id/assign", requireRole("admin"), async (req, res) => {
    res.json(
      await applyChange(req, { kind: "assignment", ...parseCommand(req, assignmentSchema) }),
    );
  });
  router.post("/complaints/:id/priority", requireRole("admin"), async (req, res) => {
    res.json(await applyChange(req, { kind: "priority", ...parseCommand(req, prioritySchema) }));
  });
  router.post("/complaints/:id/status", requireRole("admin"), async (req, res) => {
    res.json(await applyChange(req, { kind: "status", ...parseCommand(req, statusSchema) }));
  });
  router.post("/complaints/:id/comments", requireRole(...COMPLAINT_PARTIES), async (req, res) => {
    res.json(await applyChange(req, parseCommand(req, commentSchema)));
  });

  return router;
}
