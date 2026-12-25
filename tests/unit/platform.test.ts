import { passwordSchema } from "@courtyard/contracts";
import { describe, expect, test } from "vitest";
import { attachmentDisposition, safeFilename } from "../../apps/api/src/modules/files/filename";
import { loadConfig } from "../../apps/api/src/platform/config";
import { canonicalJson, requestFingerprint } from "../../apps/api/src/platform/crypto";
import { decodeCursor, encodeCursor } from "../../apps/api/src/platform/cursor";
import { AppError } from "../../apps/api/src/platform/errors";

const ID = "11111111-1111-4111-8111-111111111111";

describe("cursor serialization", () => {
  test("round-trips sort value, id and query fingerprint", () => {
    const cursor = encodeCursor({
      v: 1,
      sort: "visits.expected_at_desc",
      value: "2026-01-31T10:00:00.000Z",
      id: ID,
      q: "query-hash",
    });
    expect(
      decodeCursor(cursor, { sort: "visits.expected_at_desc", queryHash: "query-hash" }),
    ).toEqual({
      value: "2026-01-31T10:00:00.000Z",
      id: ID,
    });
  });

  test("rejects a page token reused with a different filter or sort", () => {
    const cursor = encodeCursor({
      v: 1,
      sort: "complaints.created_at_desc",
      value: "2026-01-31T10:00:00.000Z",
      id: ID,
      q: "original",
    });
    for (const expected of [
      { sort: "complaints.created_at_desc", queryHash: "changed" },
      { sort: "visits.expected_at_desc", queryHash: "original" },
    ]) {
      try {
        decodeCursor(cursor, expected);
        throw new Error("expected cursor validation to fail");
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).status).toBe(400);
        expect((error as AppError).code).toBe("INVALID_CURSOR");
      }
    }
  });

  test("rejects malformed and malformed-id tokens", () => {
    expect(() => decodeCursor("not-a-cursor", { sort: "s", queryHash: "q" })).toThrow(AppError);
    const badId = encodeCursor({ v: 1, sort: "s", value: "v", id: "not-a-uuid", q: "q" });
    expect(() => decodeCursor(badId, { sort: "s", queryHash: "q" })).toThrow(AppError);
  });
});

describe("request fingerprints", () => {
  test("canonical JSON is stable across object key ordering", () => {
    const left = canonicalJson({ operation: "visit", payload: { b: 2, a: 1 } });
    const right = canonicalJson({ payload: { a: 1, b: 2 }, operation: "visit" });
    expect(left).toBe(right);
    expect(requestFingerprint("visit", { b: 2, a: 1 })).toEqual(
      requestFingerprint("visit", { a: 1, b: 2 }),
    );
  });

  test("changes when any request field changes", () => {
    const first = requestFingerprint("visit.invite", { visitorName: "A", expectedAt: "t1" });
    const second = requestFingerprint("visit.invite", { visitorName: "B", expectedAt: "t1" });
    expect(first.equals(second)).toBe(false);
    expect(first).toHaveLength(32);
  });
});

describe("file filename safety", () => {
  test("strips path segments/control characters and forces an extension for the validated MIME", () => {
    expect(safeFilename("../../evil\u0000name.exe", "image/png")).toBe("evil_name.png");
    expect(safeFilename("photo.JPEG", "image/jpeg")).toBe("photo.jpeg");
    expect(safeFilename("notes.txt", "application/pdf")).toBe("notes.pdf");
    expect(safeFilename("...", "application/pdf")).toBe("attachment.pdf");
  });

  test("download disposition supplies an ASCII fallback and encoded UTF-8 name", () => {
    const header = attachmentDisposition(safeFilename("गार्डन report.pdf", "application/pdf"));
    expect(header.startsWith('attachment; filename="')).toBe(true);
    expect(header).toContain("filename*=UTF-8''");
    expect(header).not.toMatch(/[\r\n]/);
  });
});

describe("shared validation and config guards", () => {
  test("passwords enforce 12-128 characters", () => {
    expect(passwordSchema.safeParse("short").success).toBe(false);
    expect(passwordSchema.safeParse("Courtyard!Demo42").success).toBe(true);
    expect(passwordSchema.safeParse("x".repeat(129)).success).toBe(false);
  });

  test("production refuses demo seed, test clock, scanner-off and insecure cookie mode", () => {
    const base = {
      nodeEnv: "production" as const,
      appOrigin: "https://courtyard.example.test",
      demoSeed: false,
      scanMode: "basic" as const,
      allowInsecureHttp: false,
      testClockEnabled: false,
      databaseUrl: "postgres://app:secret@localhost:5432/courtyard",
    };
    expect(loadConfig(base).cookieSecure).toBe(true);
    expect(() => loadConfig({ ...base, demoSeed: true })).toThrow(/DEMO_SEED/);
    expect(() => loadConfig({ ...base, scanMode: "off" })).toThrow(/SCAN_MODE/);
    expect(() => loadConfig({ ...base, testClockEnabled: true })).toThrow(/TEST_CLOCK_ENABLED/);
    expect(() => loadConfig({ ...base, appOrigin: "http://localhost:8080" })).toThrow(
      /https APP_ORIGIN/,
    );
    expect(
      loadConfig({
        ...base,
        appOrigin: "http://localhost:8080",
        allowInsecureHttp: true,
      }).cookieSecure,
    ).toBe(false);
  });
});
