import { Router } from "express";
import { z } from "zod";
import { ManualClock } from "../platform/clock";
import { parseInput } from "../platform/validate";
import type { AppDeps } from "../types/auth";

const clockBodySchema = z
  .strictObject({
    now: z.iso.datetime({ offset: true }).optional(),
    advanceMs: z.number().int().min(-31_536_000_000).max(31_536_000_000).optional(),
    reset: z.boolean().optional(),
  })
  .refine(
    (value) => value.now !== undefined || value.advanceMs !== undefined || value.reset === true,
    {
      message: "Provide now, advanceMs or reset.",
    },
  );

/**
 * Test-only controlled clock. Only mounted when TEST_CLOCK_ENABLED=true and
 * NODE_ENV !== production; never part of the product API contract.
 */
export function createTestClockRouter(deps: AppDeps): Router {
  const router = Router();
  router.get("/", (_req, res) => {
    res.json({ now: deps.clock.now().toISOString() });
  });
  router.post("/", (req, res) => {
    const clock = deps.clock;
    if (!(clock instanceof ManualClock)) {
      res.status(409).json({ code: "CLOCK_NOT_MANUAL", requestId: req.requestId });
      return;
    }
    const body = parseInput(clockBodySchema, req.body ?? {});
    if (body.reset) clock.set(Date.now());
    if (body.now !== undefined) clock.set(new Date(body.now));
    if (body.advanceMs !== undefined) clock.advance(body.advanceMs);
    res.json({ now: clock.now().toISOString() });
  });
  return router;
}
