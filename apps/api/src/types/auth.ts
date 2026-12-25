import type { Role } from "@courtyard/contracts";

export interface AuthUser {
  id: string;
  societyId: string;
  name: string;
  email: string;
  role: Role;
  flatId: string | null;
  occupancyStart: Date;
  active: boolean;
  version: number;
}

export interface AuthSession {
  tokenHash: Buffer;
  csrf: string;
  expiresAt: Date;
  user: AuthUser;
}

export interface AppDeps {
  config: import("../platform/config.js").AppConfig;
  pool: import("pg").Pool;
  clock: import("../platform/clock.js").Clock;
  logger: import("pino").Logger;
}
