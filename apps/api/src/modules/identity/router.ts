import { ERROR_CODES, emailSchema, LIMITS } from "@courtyard/contracts";
import { Router } from "express";
import { z } from "zod";
import { readCookie } from "../../middleware/context";
import { writeAudit } from "../../platform/audit";
import { randomToken, sha256Buffer } from "../../platform/crypto";
import { queryOne, withTransaction } from "../../platform/db";
import { AppError, rateLimited } from "../../platform/errors";
import { createFixedWindowLimiter } from "../../platform/rateLimit";
import { parseBody } from "../../platform/validate";
import type { AppDeps } from "../../types/auth";
import { hashPassword, verifyPassword } from "./password";
import { publicSession, sessionCookie, toAuthUser, type UserRow, userColumns } from "./session";

const loginBody = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(LIMITS.passwordMax),
});
type Credentials = UserRow & { password_hash: string };

function invalidLogin(): AppError {
  return new AppError(401, ERROR_CODES.AUTH_REQUIRED, "Email or password is incorrect.");
}

/** Mount the origin-protected public login endpoint. */
export function createPublicIdentityRouter(deps: AppDeps): Router {
  const router = Router();
  const ipLimiter = createFixedWindowLimiter(15 * 60_000, deps.config.loginRateLimitPer15Min);
  const accountLimiter = createFixedWindowLimiter(15 * 60_000, deps.config.loginRateLimitPer15Min);
  let dummyHash: Promise<string> | undefined;

  router.post("/login", async (req, res) => {
    const ipLimit = ipLimiter.consume(req.ip ?? "unknown");
    if (!ipLimit.allowed) throw rateLimited(ipLimit.retryAfterSeconds);
    const { email, password } = parseBody(req, loginBody);
    const accountLimit = accountLimiter.consume(email);
    if (!accountLimit.allowed) throw rateLimited(accountLimit.retryAfterSeconds);

    const account = await queryOne<Credentials>(
      deps.pool,
      `SELECT ${userColumns}, password_hash FROM users WHERE email = $1`,
      [email],
    );
    dummyHash ??= hashPassword(deps.config, randomToken()).catch((error: unknown) => {
      dummyHash = undefined;
      throw error;
    });
    const fallbackHash = await dummyHash;
    if (
      !(await verifyPassword(account?.active ? account.password_hash : fallbackHash, password)) ||
      !account?.active
    ) {
      throw invalidLogin();
    }

    const token = randomToken();
    const tokenHash = sha256Buffer(token);
    const csrf = randomToken();
    const previousToken = readCookie(req, "sid");
    const maxAge = deps.config.sessionHours * 3_600_000;
    const session = await withTransaction(deps.pool, async (client) => {
      const current = await queryOne<Credentials>(
        client,
        `SELECT ${userColumns}, password_hash FROM users
          WHERE society_id = $1 AND id = $2 AND active FOR UPDATE`,
        [account.society_id, account.id],
      );
      if (
        !current ||
        current.password_hash !== account.password_hash ||
        current.version !== account.version
      ) {
        throw invalidLogin();
      }
      const now = deps.clock.now();
      const expiresAt = new Date(now.getTime() + maxAge);
      if (previousToken) {
        await client.query("DELETE FROM sessions WHERE token_hash = $1", [
          sha256Buffer(previousToken),
        ]);
      }
      await client.query(
        `INSERT INTO sessions (token_hash, user_id, csrf, created_at, expires_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [tokenHash, current.id, csrf, now, expiresAt],
      );
      await writeAudit(client, {
        societyId: current.society_id,
        actorId: current.id,
        entity: "user",
        entityId: current.id,
        action: "login",
        requestId: req.requestId,
        now,
      });
      return { tokenHash, csrf, expiresAt, user: toAuthUser(current) };
    });

    res.cookie("sid", token, { ...sessionCookie(deps.config), maxAge });
    res.json(publicSession(session));
  });
  return router;
}
