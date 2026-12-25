import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { DEMO_PASSWORD, SEED } from "../../../packages/db/src/seed";

/** Open the complaint list through the public sign-in form. */
async function signInToComplaints(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByRole("navigation", { name: "Primary", exact: true })
    .getByRole("link", { name: "Complaints", exact: true })
    .click();
}

test("a resident reports an issue and sees the administrator's assignment after reload", async ({
  baseURL,
  browser,
  page: resident,
}) => {
  const description = `Water is dripping from the hallway tap. E2E report ${randomUUID()}.`;
  const staff = SEED.staff.samRoy;
  const adminContext = await browser.newContext({ baseURL });

  try {
    // The resident submits a text-only report without an assignee.
    await signInToComplaints(resident, SEED.users.mira.email);
    await resident.getByRole("button", { name: "Report an issue", exact: true }).click();
    await resident.getByLabel("Category", { exact: true }).selectOption({ label: "Plumbing" });
    await resident.getByLabel("What needs attention?", { exact: true }).fill(description);
    await resident.getByRole("button", { name: "Report issue", exact: true }).click();
    await expect(resident.getByText(description, { exact: true })).toBeVisible();
    await expect(resident.getByText("Unassigned", { exact: true })).toBeVisible();
    await expect(resident.getByText("No photo was attached to this report.")).toBeVisible();

    // The administrator finds that report and assigns active seeded staff.
    const admin = await adminContext.newPage();
    await signInToComplaints(admin, SEED.users.admin.email);
    await admin.getByLabel("Category", { exact: true }).selectOption({ label: "Plumbing" });
    await admin
      .getByRole("link")
      .filter({ has: admin.getByText(description, { exact: true }) })
      .click();
    await admin
      .getByLabel("Assign to", { exact: true })
      .selectOption({ label: `${staff.name} — ${staff.trade}` });
    await admin.getByRole("button", { name: "Assign", exact: true }).click();
    await expect(admin.getByRole("button", { name: "Reassign", exact: true })).toBeVisible();

    // Reloading the original detail shows the persisted assignee and current step.
    await resident.reload();
    await expect(resident.getByText(description, { exact: true })).toBeVisible();
    await expect(resident.getByText(staff.name, { exact: true })).toBeVisible();
    const progress = resident.getByRole("list", { name: "Complaint progress" });
    await expect(
      progress.locator('[aria-current="step"]').getByText("Assigned", { exact: true }),
    ).toBeVisible();
  } finally {
    await adminContext.close();
  }
});
