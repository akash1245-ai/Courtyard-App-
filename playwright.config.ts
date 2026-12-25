import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.PLAYWRIGHT_BASE_URL;
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const chromiumExecutable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;

if (!baseURL || !testDatabaseUrl) {
  throw new Error(
    "Set PLAYWRIGHT_BASE_URL and TEST_DATABASE_URL for the isolated, seeded E2E stack.",
  );
}

const origin = new URL(baseURL);
if (
  !["http:", "https:"].includes(origin.protocol) ||
  !["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname) ||
  origin.href !== `${origin.origin}/`
) {
  throw new Error("PLAYWRIGHT_BASE_URL must be a bare loopback HTTP(S) origin.");
}

// The externally started API must use TEST_DATABASE_URL as its DATABASE_URL.
export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1,
  timeout: 90_000,
  // Resident Home's polling interval can be up to 36 seconds.
  expect: { timeout: 45_000 },
  use: { baseURL: origin.origin, trace: "retain-on-failure" },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(chromiumExecutable ? { launchOptions: { executablePath: chromiumExecutable } } : {}),
      },
    },
    ...(process.env.PLAYWRIGHT_WEBKIT === "1"
      ? [{ name: "webkit", use: { ...devices["Desktop Safari"] } }]
      : []),
  ],
});
