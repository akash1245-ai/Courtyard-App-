import { Router } from "express";
import { writeAudit } from "../../platform/audit";
import { withTransaction } from "../../platform/db";
import type { AppDeps } from "../../types/auth";
import { currentSession, publicSession, sessionCookie } from "./session";

/** Mount session endpoints behind the shared authentication and CSRF middleware. */
export function createIdentitiesRouter(deps: AppDeps): Router {
  const router = Router();
  router.get("/me", async (req, res) => {
    const session = await withTransaction(deps.pool, (client) => currentSession(client, deps, req));
    res.json(publicSession(session));
  });
  router.post("/logout", async (req, res) => {
    await withTransaction(deps.pool, async (client) => {
      const { tokenHash, user } = await currentSession(client, deps, req, { logout: true });
      await client.query("DELETE FROM sessions WHERE token_hash = $1 AND user_id = $2", [
        tokenHash,
        user.id,
      ]);
      await writeAudit(client, {
        societyId: user.societyId,
        actorId: user.id,
        entity: "user",
        entityId: user.id,
        action: "logout",
        requestId: req.requestId,
        now: deps.clock.now(),
      });
    });
    res.clearCookie("sid", sessionCookie(deps.config)).status(204).end();
  });
  return router;
}
