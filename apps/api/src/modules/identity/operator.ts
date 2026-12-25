import { randomUUID } from "node:crypto";
import { emailSchema } from "@courtyard/contracts";
import { z } from "zod";
import { writeAudit } from "../../platform/audit";
import type { AppConfig } from "../../platform/config";
import { createPool, queryOne, withTransaction } from "../../platform/db";
import { addressInput, nameInput } from "../society/validation";
import { hashPassword } from "./password";

const timezoneInput = z
  .string()
  .min(1)
  .max(100)
  .refine((value) => {
    if (/^[+-]/.test(value)) return false;
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Enter a valid IANA time zone.");

export const bootstrapArgs = z.tuple([
  nameInput,
  addressInput,
  timezoneInput,
  nameInput,
  emailSchema,
  nameInput,
  emailSchema,
]);

/** Create a society and both initial operators atomically. */
export async function bootstrap(
  config: AppConfig,
  [name, address, timezone, adminName, adminEmail, guardName, guardEmail]: z.infer<
    typeof bootstrapArgs
  >,
  adminPassword: string,
  guardPassword: string,
): Promise<string> {
  const adminHash = await hashPassword(config, adminPassword);
  const guardHash = await hashPassword(config, guardPassword);
  const db = createPool(config.databaseUrl);
  try {
    return await withTransaction(db, async (client) => {
      const {
        rows: [society],
      } = await client.query<{ id: string }>(
        "INSERT INTO societies (name, address, timezone) VALUES ($1, $2, $3) RETURNING id",
        [name, address, timezone],
      );
      if (!society) throw new Error("Society insert returned no row.");
      const { rows } = await client.query<{ id: string; role: string }>(
        `INSERT INTO users (society_id, name, email, password_hash, role)
         VALUES ($1, $2, $3, $4, 'admin'), ($1, $5, $6, $7, 'security') RETURNING id, role`,
        [society.id, adminName, adminEmail, adminHash, guardName, guardEmail, guardHash],
      );
      const admin = rows.find((row) => row.role === "admin");
      if (!admin || rows.length !== 2) throw new Error("Operator insert returned incomplete rows.");
      const context = {
        societyId: society.id,
        actorId: admin.id,
        requestId: randomUUID(),
        now: new Date(),
      };
      await writeAudit(client, {
        ...context,
        entity: "society",
        entityId: society.id,
        action: "bootstrapped_by_operator",
      });
      for (const user of rows) {
        await writeAudit(client, {
          ...context,
          entity: "user",
          entityId: user.id,
          action: "created_by_operator",
        });
      }
      return society.id;
    });
  } finally {
    await db.end();
  }
}

/** Reset the identified account and revoke all its sessions in the same transaction. */
export async function resetPassword(
  config: AppConfig,
  email: string,
  password: string,
): Promise<boolean> {
  const passwordHash = await hashPassword(config, password);
  const db = createPool(config.databaseUrl);
  try {
    return await withTransaction(db, async (client) => {
      const user = await queryOne<{ id: string; society_id: string }>(
        client,
        "SELECT id, society_id FROM users WHERE email = $1 FOR UPDATE",
        [email],
      );
      if (!user) return false;
      await client.query(
        "UPDATE users SET password_hash = $3, version = version + 1 WHERE society_id = $1 AND id = $2",
        [user.society_id, user.id, passwordHash],
      );
      await client.query("DELETE FROM sessions WHERE user_id = $1", [user.id]);
      // The audit schema needs a tenant user; the action names the CLI as the origin.
      await writeAudit(client, {
        societyId: user.society_id,
        actorId: user.id,
        entity: "user",
        entityId: user.id,
        action: "password_reset_by_operator",
        requestId: randomUUID(),
        now: new Date(),
      });
      return true;
    });
  } finally {
    await db.end();
  }
}
