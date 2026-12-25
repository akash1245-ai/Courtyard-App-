import { expect, type Page, test } from "@playwright/test";
import { DEMO_PASSWORD, SEED } from "../../../packages/db/src/seed";

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

function trackPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

test("admin can open notices, settings and directory without runtime errors", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signIn(page, SEED.users.admin.email);
  await expect(
    page
      .getByRole("navigation", { name: "Primary", exact: true })
      .getByRole("link", { name: "Directory", exact: true }),
  ).toBeVisible();

  await page.goto("/notices");
  await expect(page.getByRole("heading", { name: "Notices", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Lift service this Friday" })).toBeVisible();

  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await expect(page.getByLabel("Society name", { exact: true })).toHaveValue("Lakeview Residences");

  await page.goto("/directory");
  await expect(page.getByRole("heading", { name: "Directory", level: 1 })).toBeVisible();
  await expect(page.getByText("Mira Shah").first()).toBeVisible();

  await page.goto("/visits");
  await expect(page.getByRole("heading", { name: "Visits", level: 1 })).toBeVisible();

  await page.goto("/complaints");
  await expect(page.getByRole("heading", { name: "Complaints", level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});

test("resident can read a published notice and open the report form", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signIn(page, SEED.users.mira.email);
  await expect(page.getByRole("heading", { name: "Pending approvals" })).toBeVisible();
  await page.goto("/notices");
  await expect(page.getByRole("heading", { name: "Notices", level: 1 })).toBeVisible();
  await expect(page.getByText("Lift service this Friday").first()).toBeVisible();
  await expect(page.getByText("Block B community evening")).toHaveCount(0);

  await page.goto(`/notices/${SEED.notices.liftService.id}`);
  await expect(page.getByRole("heading", { name: "Lift service this Friday" })).toBeVisible();
  await expect(page.getByRole("button", { name: /lift-service-notice\.pdf/i })).toBeVisible();
  expect(errors).toEqual([]);
});
