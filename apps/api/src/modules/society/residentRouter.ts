import type { Router } from "express";
import { requireRole } from "../../middleware/auth";
import { parseBody, parseQuery, parseUuidParam } from "../../platform/validate";
import type { AppDeps } from "../../types/auth";
import { hashPassword } from "../identity/password";
import { publicUser, toAuthUser } from "../identity/session";
import { directoryPageQuery, listDirectory } from "./directory";
import { addResident, changeResident } from "./residents";
import { withActor } from "./transaction";
import { addResidentBody, changeResidentBody } from "./validation";

/** Register the admin-only resident directory and membership commands. */
export function registerResidentRoutes(router: Router, deps: AppDeps): void {
  const admin = requireRole("admin");
  router.get("/residents", admin, async (req, res) => {
    const query = parseQuery(req, directoryPageQuery);
    const page = await withActor(
      deps,
      req,
      (client, actor) => listDirectory(client, actor, "residents", query),
      "admin",
    );
    res.json({ ...page, items: page.items.map((row) => publicUser(toAuthUser(row))) });
  });
  router.post("/residents", admin, async (req, res) => {
    const input = parseBody(req, addResidentBody);
    const passwordHash = await hashPassword(deps.config, input.password);
    const row = await withActor(
      deps,
      req,
      (client, actor) => addResident(client, deps, req, actor, input, passwordHash),
      "admin",
    );
    res.json(publicUser(toAuthUser(row)));
  });
  router.patch("/residents/:id", admin, async (req, res) => {
    const id = parseUuidParam(req);
    const input = parseBody(req, changeResidentBody);
    const row = await withActor(
      deps,
      req,
      (client, actor) => changeResident(client, deps, req, actor, id, input),
      "admin",
    );
    res.json(publicUser(toAuthUser(row)));
  });
}
