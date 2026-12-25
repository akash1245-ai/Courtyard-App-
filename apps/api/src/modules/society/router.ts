import { ERROR_CODES } from "@courtyard/contracts";
import { Router } from "express";
import { requireRole } from "../../middleware/auth";
import { queryOne } from "../../platform/db";
import { conflict, notFound } from "../../platform/errors";
import { parseBody, parseQuery } from "../../platform/validate";
import type { AppDeps } from "../../types/auth";
import { directoryPageQuery, flatsPageQuery, listDirectory, type Society } from "./directory";
import { registerResidentRoutes } from "./residentRouter";
import { auditChange, withActor } from "./transaction";
import { blockBody, flatBody, societyBody, staffBody } from "./validation";

/** Mount society settings and tenant-scoped directory resources. */
export function createSocietyRouter(deps: AppDeps): Router {
  const router = Router();
  const admin = requireRole("admin");
  const societyColumns = "id, name, address, timezone, version";

  router.get("/society", async (req, res) => {
    const result = await withActor(deps, req, async (client, actor) => {
      const society = await queryOne<Society>(
        client,
        `SELECT ${societyColumns} FROM societies WHERE id = $1`,
        [actor.societyId],
      );
      if (!society) throw notFound();
      return society;
    });
    res.json(result);
  });
  router.patch("/society", admin, async (req, res) => {
    const { name, address, version } = parseBody(req, societyBody);
    const result = await withActor(
      deps,
      req,
      async (client, actor) => {
        const society = await queryOne<Society>(
          client,
          `SELECT ${societyColumns} FROM societies WHERE id = $1 FOR UPDATE`,
          [actor.societyId],
        );
        if (!society) throw notFound();
        if (society.version !== version) {
          throw conflict(
            ERROR_CODES.VERSION_CONFLICT,
            "Society settings changed. Refresh and try again.",
          );
        }
        const updated = await queryOne<Society>(
          client,
          `UPDATE societies SET name = $2, address = $3, version = version + 1
          WHERE id = $1 RETURNING ${societyColumns}`,
          [actor.societyId, name, address],
        );
        await auditChange(client, req, actor, deps.clock.now(), "society", society.id, "updated");
        return updated;
      },
      "admin",
    );
    res.json(result);
  });

  router.get("/blocks", async (req, res) => {
    const query = parseQuery(req, directoryPageQuery);
    res.json(
      await withActor(deps, req, (client, actor) => listDirectory(client, actor, "blocks", query)),
    );
  });
  router.post("/blocks", admin, async (req, res) => {
    const { name } = parseBody(req, blockBody);
    const result = await withActor(
      deps,
      req,
      async (client, actor) => {
        const {
          rows: [block],
        } = await client.query<{ id: string; name: string }>(
          "INSERT INTO blocks (society_id, name) VALUES ($1, $2) RETURNING id, name",
          [actor.societyId, name],
        );
        if (!block) throw new Error("Block insert returned no row.");
        await auditChange(client, req, actor, deps.clock.now(), "block", block.id, "created");
        return block;
      },
      "admin",
    );
    res.json(result);
  });

  router.get("/flats", async (req, res) => {
    const query = parseQuery(req, flatsPageQuery);
    res.json(
      await withActor(deps, req, (client, actor) => listDirectory(client, actor, "flats", query)),
    );
  });
  router.post("/flats", admin, async (req, res) => {
    const { blockId, label } = parseBody(req, flatBody);
    const result = await withActor(
      deps,
      req,
      async (client, actor) => {
        const flat = await queryOne<{ id: string; label: string; blockId: string }>(
          client,
          `INSERT INTO flats (society_id, block_id, label)
           SELECT society_id, id, $3 FROM blocks WHERE society_id = $1 AND id = $2
         RETURNING id, label, block_id AS "blockId"`,
          [actor.societyId, blockId, label],
        );
        if (!flat) throw notFound("We could not find that block.");
        await auditChange(client, req, actor, deps.clock.now(), "flat", flat.id, "created");
        return flat;
      },
      "admin",
    );
    res.json(result);
  });

  router.get("/staff", admin, async (req, res) => {
    const query = parseQuery(req, directoryPageQuery);
    res.json(
      await withActor(
        deps,
        req,
        (client, actor) => listDirectory(client, actor, "staff", query),
        "admin",
      ),
    );
  });
  router.post("/staff", admin, async (req, res) => {
    const { name, trade } = parseBody(req, staffBody);
    const result = await withActor(
      deps,
      req,
      async (client, actor) => {
        const {
          rows: [staff],
        } = await client.query<{ id: string; name: string; trade: string; active: boolean }>(
          "INSERT INTO staff (society_id, name, trade) VALUES ($1, $2, $3) RETURNING id, name, trade, active",
          [actor.societyId, name, trade],
        );
        if (!staff) throw new Error("Staff insert returned no row.");
        await auditChange(client, req, actor, deps.clock.now(), "staff", staff.id, "created");
        return staff;
      },
      "admin",
    );
    res.json(result);
  });
  registerResidentRoutes(router, deps);
  return router;
}
