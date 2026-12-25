import { Router } from "express";
import type { AppDeps } from "./types/auth";

export function createHealthRouter(deps: AppDeps): Router {
  const router = Router();

  router.get("/health/live", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  router.get("/health/ready", async (_req, res) => {
    try {
      const result = await deps.pool.query<{ ok: number }>(
        `SELECT CASE
                  WHEN to_regclass('public.pgmigrations') IS NOT NULL
                   AND to_regclass('public.visits') IS NOT NULL
                   AND to_regclass('public.users') IS NOT NULL
                  THEN 1 ELSE 0 END AS ok`,
      );
      if (result.rows[0]?.ok === 1) {
        res.status(200).json({ status: "ready" });
      } else {
        res.status(503).json({ status: "not_ready", reason: "migrations_pending" });
      }
    } catch {
      res.status(503).json({ status: "not_ready", reason: "database_unavailable" });
    }
  });

  return router;
}
