import argon2 from "argon2";

/** Local-only password shared by every seeded demo user. */
export const DEMO_PASSWORD = "Courtyard!Demo42";

/** Argon2id parameters from the delivery contract (19 MiB, 2 passes, 1 lane). */
export const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
  hashLength: 32,
} as const;

/** Hash an arbitrary password with the project's Argon2id parameters. */
export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

let demoHashPromise: Promise<string> | undefined;

/** Lazily hash the shared demo password once per process. */
export function hashDemoPassword(): Promise<string> {
  demoHashPromise ??= hashPassword(DEMO_PASSWORD);
  return demoHashPromise;
}
