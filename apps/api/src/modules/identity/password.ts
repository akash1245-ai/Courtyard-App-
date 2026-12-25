import argon2 from "argon2";
import type { AppConfig } from "../../platform/config";

/** Hash a password using the configured Argon2id cost parameters. */
export function hashPassword(config: AppConfig, password: string): Promise<string> {
  return argon2.hash(password, { ...config.passwordHash, type: argon2.argon2id });
}

/** Verify a password against its stored Argon2 digest. */
export function verifyPassword(hash: string, password: string): Promise<boolean> {
  return argon2.verify(hash, password);
}
