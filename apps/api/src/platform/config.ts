import { existsSync } from "node:fs";
import path from "node:path";
import { DEFAULT_SESSION_HOURS, MAX_JSON_BYTES } from "@courtyard/contracts";

export type NodeEnvName = "development" | "test" | "production";

export interface AppConfig {
  nodeEnv: NodeEnvName;
  port: number;
  appOrigin: string;
  databaseUrl: string;
  demoSeed: boolean;
  sessionHours: number;
  logLevel: string;
  scanMode: "basic" | "off";
  jobIntervalSeconds: number;
  cookieSecure: boolean;
  allowInsecureHttp: boolean;
  testClockEnabled: boolean;
  retentionEnabled: boolean;
  retentionVisitorDays: number;
  retentionAuditDays: number;
  rateLimitPerMinute: number;
  writeRateLimitPerMinute: number;
  loginRateLimitPer15Min: number;
  jsonLimitBytes: number;
  passwordHash: {
    memoryCost: number;
    timeCost: number;
    parallelism: number;
  };
}

let envLoaded = false;

/** Load the nearest .env once. Existing process env always wins. */
export function loadEnvFiles(): void {
  if (envLoaded) return;
  envLoaded = true;
  const candidates = [
    process.env.ENV_FILE,
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "../.env"),
    path.resolve(process.cwd(), "../../.env"),
    path.resolve(import.meta.dirname, "../../../../.env"),
  ].filter((value): value is string => Boolean(value));
  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue;
    try {
      process.loadEnvFile(candidate);
    } catch {
      // Ignore malformed/missing env files; defaults + validation still apply.
    }
    break;
  }
}

function readEnv(name: string): string | undefined {
  const value = process.env[name];
  if (value === undefined || value === "") return undefined;
  return value;
}

function parseBool(name: string, fallback: boolean): boolean {
  const raw = readEnv(name);
  if (raw === undefined) return fallback;
  const normalized = raw.toLowerCase();
  if (["true", "1", "yes", "on"].includes(normalized)) return true;
  if (["false", "0", "no", "off"].includes(normalized)) return false;
  throw new Error(`Invalid boolean for ${name}: ${raw}`);
}

function parseIntEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = readEnv(name);
  if (raw === undefined) return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}.`);
  }
  return parsed;
}

function normalizeOrigin(value: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`APP_ORIGIN is not a valid URL: ${value}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("APP_ORIGIN must use http or https.");
  }
  if (
    parsed.pathname !== "/" ||
    parsed.search ||
    parsed.hash ||
    parsed.username ||
    parsed.password
  ) {
    throw new Error("APP_ORIGIN must be a bare origin such as http://localhost:5173.");
  }
  return parsed.origin;
}

function isPostgresUrl(value: string): boolean {
  return /^postgres(ql)?:\/\//.test(value);
}

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  loadEnvFiles();

  const rawNodeEnv = overrides.nodeEnv ?? readEnv("NODE_ENV") ?? "development";
  if (!["development", "test", "production"].includes(rawNodeEnv)) {
    throw new Error(`Unsupported NODE_ENV: ${rawNodeEnv}`);
  }
  const nodeEnv = rawNodeEnv as NodeEnvName;

  const appOrigin = normalizeOrigin(
    overrides.appOrigin ?? readEnv("APP_ORIGIN") ?? "http://localhost:5173",
  );
  const databaseUrl =
    overrides.databaseUrl ??
    readEnv("DATABASE_URL") ??
    "postgres://courtyard:courtyard@localhost:5432/courtyard";
  if (!isPostgresUrl(databaseUrl)) {
    throw new Error("DATABASE_URL must be a PostgreSQL connection URL.");
  }

  const allowInsecureHttp = overrides.allowInsecureHttp ?? parseBool("ALLOW_INSECURE_HTTP", false);
  const scanModeRaw = overrides.scanMode ?? readEnv("SCAN_MODE") ?? "basic";
  if (scanModeRaw !== "basic" && scanModeRaw !== "off") {
    throw new Error("SCAN_MODE must be 'basic' or 'off'.");
  }
  const logLevel = overrides.logLevel ?? readEnv("LOG_LEVEL") ?? "info";

  const config: AppConfig = {
    nodeEnv,
    port: overrides.port ?? parseIntEnv("PORT", 3000, 1, 65535),
    appOrigin,
    databaseUrl,
    demoSeed: overrides.demoSeed ?? parseBool("DEMO_SEED", false),
    sessionHours:
      overrides.sessionHours ?? parseIntEnv("SESSION_HOURS", DEFAULT_SESSION_HOURS, 1, 720),
    logLevel,
    scanMode: scanModeRaw,
    jobIntervalSeconds:
      overrides.jobIntervalSeconds ?? parseIntEnv("JOB_INTERVAL_SECONDS", 30, 1, 86_400),
    cookieSecure: overrides.cookieSecure ?? appOrigin.startsWith("https://"),
    allowInsecureHttp,
    testClockEnabled: overrides.testClockEnabled ?? parseBool("TEST_CLOCK_ENABLED", false),
    retentionEnabled: overrides.retentionEnabled ?? parseBool("RETENTION_ENABLED", false),
    retentionVisitorDays:
      overrides.retentionVisitorDays ?? parseIntEnv("RETENTION_VISITOR_DAYS", 90, 1, 3650),
    retentionAuditDays:
      overrides.retentionAuditDays ?? parseIntEnv("RETENTION_AUDIT_DAYS", 180, 1, 3650),
    rateLimitPerMinute:
      overrides.rateLimitPerMinute ?? parseIntEnv("RATE_LIMIT_PER_MINUTE", 6000, 1, 1_000_000),
    writeRateLimitPerMinute:
      overrides.writeRateLimitPerMinute ??
      parseIntEnv("WRITE_RATE_LIMIT_PER_MINUTE", 3000, 1, 1_000_000),
    loginRateLimitPer15Min:
      overrides.loginRateLimitPer15Min ??
      parseIntEnv("LOGIN_RATE_LIMIT_PER_15_MIN", 30, 1, 100_000),
    jsonLimitBytes: overrides.jsonLimitBytes ?? MAX_JSON_BYTES,
    passwordHash: overrides.passwordHash ?? {
      memoryCost: 19_456,
      timeCost: 2,
      parallelism: 1,
    },
  };

  if (config.nodeEnv === "production") {
    if (config.demoSeed) {
      throw new Error("Refusing to start: DEMO_SEED must be false in production.");
    }
    if (config.scanMode === "off") {
      throw new Error("Refusing to start: SCAN_MODE cannot be 'off' in production.");
    }
    if (config.testClockEnabled) {
      throw new Error("Refusing to start: TEST_CLOCK_ENABLED cannot be enabled in production.");
    }
    if (!config.cookieSecure && !config.allowInsecureHttp) {
      throw new Error(
        "Refusing to start: production requires an https APP_ORIGIN (secure cookies) unless ALLOW_INSECURE_HTTP=true is set for local HTTP-only compose runs.",
      );
    }
  }

  return config;
}

export function isProduction(config: AppConfig): boolean {
  return config.nodeEnv === "production";
}
