import { test, expect } from "@playwright/test";
import { loginAs } from "../helpers/auth";

async function assertNoHorizontalOverflow(page: import("@playwright/test").Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(2);
}

test.describe("Lab 4 Visual & Responsive Checks (RESP-01..RESP-03)", () => {
  test("Staff Dashboard, Requester Dashboard, and Actions Taken at desktop/tablet/mobile", async ({
    page,
  }, testInfo) => {
    const viewport = testInfo.project.name;

    // 1. Staff Dashboard
    await loginAs(page, "alex.thompson@tiktockit.com", "Staff123!");
    await expect(page.getByRole("heading", { name: /Welcome back, Alex/i })).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await page.screenshot({
      path: `../artifacts/lab-04/screenshots/staff-dashboard/${viewport}.png`,
      fullPage: true,
    });

    // 2. Actions Taken on Staff Ticket Detail (seeded ticket TKT-2026-900006 has 3 actions)
    await page.goto("/queue");
    await page.getByPlaceholder(/Search by ticket number/i).fill("TKT-2026-900006");
    await page.getByRole("button", { name: "Search" }).click();
    await page.locator("a:has-text('TKT-2026-900006'):visible").first().click();
    await expect(page.getByRole("heading", { name: "Actions Taken" })).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await page.screenshot({
      path: `../artifacts/lab-04/screenshots/actions-taken/${viewport}.png`,
      fullPage: true,
    });

    // Desktop-only extra evidence screenshots (admin dashboard, resolution gate, empty requester)
    if (viewport === "desktop") {
      // Resolution gate screenshot on TKT-2026-900007 (IN_PROGRESS, 0 actions)
      await page.goto("/queue");
      await page.getByPlaceholder(/Search by ticket number/i).fill("TKT-2026-900007");
      await page.getByRole("button", { name: "Search" }).click();
      await page.locator("a:has-text('TKT-2026-900007')").first().click();
      await expect(page.getByText(/To resolve: record at least one Action Taken/i)).toBeVisible();
      await page.screenshot({
        path: `../artifacts/lab-04/screenshots/actions-taken/resolution-gate.png`,
        fullPage: true,
      });

      // Admin dashboard
      await page.getByRole("button", { name: "Logout" }).click();
      await loginAs(page, "admin@tiktockit.com", "Admin123!");
      await expect(page.getByRole("link", { name: /User accounts/i })).toBeVisible();
      await page.screenshot({
        path: `../artifacts/lab-04/screenshots/staff-dashboard/admin-dashboard.png`,
        fullPage: true,
      });

      // Empty Requester dashboard (David Lee)
      await page.getByRole("button", { name: "Logout" }).click();
      await loginAs(page, "david.lee@example.com", "Requester123!");
      await expect(page.getByText(/You have no tickets yet/i)).toBeVisible();
      await page.screenshot({
        path: `../artifacts/lab-04/screenshots/requester-dashboard/requester-empty.png`,
        fullPage: true,
      });
    }

    // 3. Requester Dashboard (Jennifer Anderson)
    await page.getByRole("button", { name: "Logout" }).click();
    await loginAs(page, "jennifer.anderson@example.com", "Requester123!");
    await expect(page.getByRole("heading", { name: /Welcome back, Jennifer/i })).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await page.screenshot({
      path: `../artifacts/lab-04/screenshots/requester-dashboard/${viewport}.png`,
      fullPage: true,
    });
  });
});
