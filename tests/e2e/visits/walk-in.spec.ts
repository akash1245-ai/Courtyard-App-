import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { DEMO_PASSWORD, SEED } from "../../../packages/db/src/seed";

/** Sign in through the UI using a seeded account. */
async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("walk-in is approved at home, admitted and checked out at the gate", async ({
  baseURL,
  browser,
  page: resident,
}) => {
  const visitor = `E2E Visitor ${randomUUID().slice(0, 8)}`;
  const guardContext = await browser.newContext({ baseURL });

  try {
    const guard = await guardContext.newPage();
    await signIn(resident, SEED.users.mira.email);
    await expect(resident.getByRole("heading", { name: "Pending approvals" })).toBeVisible();
    await signIn(guard, SEED.users.gate.email);

    // Record a walk-in while the resident is viewing Home.
    await guard.getByRole("button", { name: "Record walk-in", exact: true }).click();
    await guard
      .getByLabel("Block", { exact: true })
      .selectOption({ label: SEED.blocks.lakeviewA.name });
    await guard.getByLabel("Flat", { exact: true }).selectOption({ label: SEED.flats.a402.label });
    await guard.getByLabel("Visitor name", { exact: true }).fill(visitor);
    await guard.getByLabel("Mobile number", { exact: true }).fill(SEED.visits.devPatel.mobile);
    await guard.getByLabel("Purpose", { exact: true }).fill("Parcel delivery");
    const pendingCard = resident.locator('div[class*="pendingCard"]').filter({
      has: resident.getByText(visitor, { exact: true }),
    });
    await resident.bringToFront();
    expect(await resident.evaluate("document.visibilityState")).toBe("visible");
    const [{ response, receivedAt }] = await Promise.all([
      guard
        .waitForResponse(
          (response) =>
            response.request().method() === "POST" &&
            new URL(response.url()).pathname === "/api/v1/visits/walk-ins",
        )
        .then((response) => ({ response, receivedAt: performance.now() })),
      guard.getByRole("button", { name: "Record walk-in", exact: true }).click(),
    ]);
    expect(response.ok(), `Walk-in creation returned HTTP ${response.status()}`).toBe(true);
    expect(await resident.evaluate("document.visibilityState")).toBe("visible");
    const remainingMs = Math.floor(7_000 - (performance.now() - receivedAt));
    expect(remainingMs, "Time remaining to show the pending walk-in on Home").toBeGreaterThan(0);
    await expect(pendingCard, "Pending walk-in appears within seven seconds").toBeVisible({
      timeout: remainingMs,
    });

    // A newly recorded walk-in cannot be admitted before the resident approves.
    await guard.getByRole("tab", { name: "Waiting", exact: true }).click();
    const gateVisitor = guard.getByText(visitor, { exact: true });
    const gateCard = guard
      .locator('div[class*="gateCard"]:not([class*="gateCardHeader"])')
      .filter({ has: gateVisitor });
    const confirmEntry = gateCard.getByRole("button", { name: "Confirm entry", exact: true });
    await guard.getByRole("searchbox", { name: "Search by name or flat" }).fill(visitor);
    await expect(gateVisitor).toBeVisible();
    await expect(gateCard.getByText("Waiting for resident", { exact: true })).toBeVisible();
    await expect(confirmEntry).toHaveCount(0);

    // Approve this visitor on Home, then open the resulting visit detail.
    await resident.bringToFront();
    await pendingCard.getByRole("button", { name: "Approve", exact: true }).click();
    const approval = resident.getByRole("dialog", { name: "Approve this visit?" });
    await expect(approval).toContainText(visitor);
    await approval.getByRole("button", { name: "Approve", exact: true }).click();
    await resident.getByRole("link", { name: new RegExp(`^${visitor}\\b`) }).click();
    await expect(resident.getByText("Request approved by resident", { exact: true })).toBeVisible();

    // Verify the expected visitor in the guard UI and confirm entry and exit.
    await guard.bringToFront();
    await guard.getByRole("tab", { name: "Expected", exact: true }).click();
    await expect(gateVisitor).toBeVisible();
    await expect(gateCard.getByText("Approved", { exact: true })).toBeVisible();
    await confirmEntry.click();
    const entry = guard.getByRole("dialog", { name: "Confirm entry?" });
    await expect(entry).toContainText(`Verify ${visitor}'s identity`);
    await entry.getByRole("button", { name: "Confirm entry", exact: true }).click();
    await guard.getByRole("tab", { name: "Inside", exact: true }).click();
    await expect(gateVisitor).toBeVisible();
    await gateCard.getByRole("button", { name: "Record exit", exact: true }).click();
    const exit = guard.getByRole("dialog", { name: "Record exit?" });
    await expect(exit).toContainText(visitor);
    await exit.getByRole("button", { name: "Record exit", exact: true }).click();
    await guard.getByRole("tab", { name: "History", exact: true }).click();
    await expect(gateVisitor).toBeVisible();
    await expect(gateCard.getByText("Exited", { exact: true })).toBeVisible();

    // Reload the same resident detail to verify the recorded state survives navigation.
    await resident.reload();
    await expect(resident.getByRole("heading", { name: visitor, exact: true })).toBeVisible();
    await expect(resident.getByText("Exited", { exact: true })).toBeVisible();
    await expect(resident.getByText("Entry confirmed at gate", { exact: true })).toBeVisible();
    await expect(resident.getByText("Exit recorded at gate", { exact: true })).toBeVisible();
  } finally {
    await guardContext.close();
  }
});
