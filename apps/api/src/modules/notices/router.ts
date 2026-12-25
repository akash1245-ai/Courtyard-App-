import { versionBodySchema } from "@courtyard/contracts";
import { Router } from "express";
import { requireRole } from "../../middleware/auth";
import { requestFingerprint } from "../../platform/crypto";
import {
  parseBody,
  parseIdempotencyKey,
  parseQuery,
  parseUuidParam,
} from "../../platform/validate";
import type { AppDeps } from "../../types/auth";
import { withActor } from "../society/transaction";
import { createDraft, markNoticeRead, publishNotice, updateNotice } from "./commands";
import { getNotice, listNotices } from "./queries";
import {
  createNoticeSchema,
  editNoticeSchema,
  noticeQuerySchema,
  readNoticeForm,
} from "./validation";

/** Mount notice feed, draft management, publishing and explicit versioned receipts. */
export function createNoticesRouter(deps: AppDeps): Router {
  const router = Router();
  const read = requireRole("admin", "resident");
  const admin = requireRole("admin");
  const resident = requireRole("resident");
  const { clock } = deps;
  const production = deps.config.nodeEnv === "production";

  router.get("/notices", read, async (req, res) => {
    const query = parseQuery(req, noticeQuerySchema);
    res.json(await withActor(deps, req, (client, actor) => listNotices(client, actor, query)));
  });

  router.get("/notices/:id", read, async (req, res) => {
    const id = parseUuidParam(req);
    res.json(await withActor(deps, req, (client, actor) => getNotice(client, actor, id)));
  });

  router.post("/notices", admin, async (req, res) => {
    const key = parseIdempotencyKey(req);
    const { content, attachments, attachmentFingerprints } = await readNoticeForm(
      req,
      createNoticeSchema,
      production,
    );
    const fingerprint = requestFingerprint("notice.create", {
      content,
      attachments: attachmentFingerprints,
    });
    const result = await withActor(
      deps,
      req,
      (client, actor) =>
        createDraft(
          { client, actor, clock, requestId: req.requestId },
          content,
          key,
          fingerprint,
          attachments,
        ),
      "admin",
    );
    res.json(result);
  });

  router.put("/notices/:id", admin, async (req, res) => {
    const id = parseUuidParam(req);
    const { content, attachments } = await readNoticeForm(req, editNoticeSchema, production);
    const result = await withActor(
      deps,
      req,
      (client, actor) =>
        updateNotice({ client, actor, clock, requestId: req.requestId }, id, content, attachments),
      "admin",
    );
    res.json(result);
  });

  router.post("/notices/:id/publish", admin, async (req, res) => {
    const id = parseUuidParam(req);
    const { version } = parseBody(req, versionBodySchema);
    const result = await withActor(
      deps,
      req,
      (client, actor) =>
        publishNotice({ client, actor, clock, requestId: req.requestId }, id, version),
      "admin",
    );
    res.json(result);
  });

  router.put("/notices/:id/read", resident, async (req, res) => {
    const id = parseUuidParam(req);
    const { version } = parseBody(req, versionBodySchema);
    const result = await withActor(
      deps,
      req,
      (client, actor) =>
        markNoticeRead({ client, actor, clock, requestId: req.requestId }, id, version),
      "resident",
    );
    res.json(result);
  });

  return router;
}
