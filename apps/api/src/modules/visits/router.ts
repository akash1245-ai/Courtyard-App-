import { versionBodySchema } from "@courtyard/contracts";
import { Router } from "express";
import { requireRole } from "../../middleware/auth";
import { getAuth } from "../../middleware/context";
import { unsupportedMedia } from "../../platform/errors";
import {
  parseBody,
  parseIdempotencyKey,
  parseQuery,
  parseUuidParam,
} from "../../platform/validate";
import type { AppDeps } from "../../types/auth";
import { createVisit, transitionVisit, visitActions } from "./commands";
import { inviteSchema, visitsQuerySchema, walkInSchema } from "./inputs";
import { getVisit, listVisits } from "./queries";

/** All visit reads and commands mounted under the authenticated API. */
export function createVisitsRouter(deps: AppDeps): Router {
  const router = Router();
  router.get("/visits", async (req, res) => {
    res.json(await listVisits(deps, getAuth(req), parseQuery(req, visitsQuerySchema)));
  });
  router.get("/visits/:id", async (req, res) => {
    res.json(await getVisit(deps, getAuth(req), parseUuidParam(req)));
  });

  router.post("/visits/invites", requireRole("resident"), async (req, res) => {
    if (!req.is(["application/json", "application/*+json"]))
      throw unsupportedMedia("Expected JSON.");
    const body = parseBody(req, inviteSchema);
    const key = parseIdempotencyKey(req);
    res.json(
      await createVisit(deps, { auth: getAuth(req), requestId: req.requestId }, key, {
        source: "invite",
        body,
      }),
    );
  });
  router.post("/visits/walk-ins", requireRole("security"), async (req, res) => {
    if (!req.is(["application/json", "application/*+json"]))
      throw unsupportedMedia("Expected JSON.");
    const body = parseBody(req, walkInSchema);
    const key = parseIdempotencyKey(req);
    res.json(
      await createVisit(deps, { auth: getAuth(req), requestId: req.requestId }, key, {
        source: "walk_in",
        body,
      }),
    );
  });

  for (const action of visitActions) {
    const role = action === "approve" || action === "reject" ? "resident" : "security";
    router.post(`/visits/:id/${action}`, requireRole(role), async (req, res) => {
      if (!req.is(["application/json", "application/*+json"]))
        throw unsupportedMedia("Expected JSON.");
      const id = parseUuidParam(req);
      const { version } = parseBody(req, versionBodySchema);
      res.json(
        await transitionVisit(
          deps,
          { auth: getAuth(req), requestId: req.requestId },
          id,
          version,
          action,
        ),
      );
    });
  }
  return router;
}
