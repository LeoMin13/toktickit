import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { loginAs } from "../helpers/auth";

test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "accessibility audit runs on desktop");
});

test.describe("Lab 4 Accessibility Audit (A11Y-01..A11Y-03)", () => {
  test("A11Y-01: Staff Dashboard, Requester Dashboard, and Actions Taken have zero serious/critical axe violations", async ({
    page,
  }) => {
    await loginAs(page, "alex.thompson@tiktockit.com", "Staff123!");
    await expect(page.getByRole("heading", { name: /Welcome back, Alex/i })).toBeVisible();
    const staffScan = await new AxeBuilder({ page }).analyze();
    const staffSevere = staffScan.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical"
    );
    expect(staffSevere).toEqual([]);

    // Staff Ticket Detail with Actions Taken
    await page.goto("/queue");
    await page.getByPlaceholder(/Search by ticket number/i).fill("TKT-2026-900006");
    await page.getByRole("button", { name: "Search" }).click();
    await page.locator("a:has-text('TKT-2026-900006')").first().click();
    await expect(page.getByRole("heading", { name: "Actions Taken" })).toBeVisible();
    const detailScan = await new AxeBuilder({ page }).analyze();
    const detailSevere = detailScan.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical"
    );
    expect(detailSevere).toEqual([]);

    // Requester Dashboard
    await page.getByRole("button", { name: "Logout" }).click();
    await loginAs(page, "jennifer.anderson@example.com", "Requester123!");
    await expect(page.getByRole("heading", { name: /Welcome back, Jennifer/i })).toBeVisible();
    const reqScan = await new AxeBuilder({ page }).analyze();
    const reqSevere = reqScan.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical"
    );
    expect(reqSevere).toEqual([]);
  });

  test("A11Y-02 & A11Y-03: keyboard tabbing works on Dashboard and Actions Taken live regions announce updates", async ({
    page,
  }) => {
    await loginAs(page, "alex.thompson@tiktockit.com", "Staff123!");
    await expect(page.getByRole("heading", { name: /Welcome back, Alex/i })).toBeVisible();

    // Tab reaches interactive links
    await page.keyboard.press("Tab");
    const activeTag = await page.evaluate(() => document.activeElement?.tagName);
    expect(["A", "BUTTON"]).toContain(activeTag);

    // Open Actions form and submit empty -> role="alert" validation errors announced
    await page.goto("/queue");
    await page.getByPlaceholder(/Search by ticket number/i).fill("TKT-2026-900006");
    await page.getByRole("button", { name: "Search" }).click();
    await page.locator("a:has-text('TKT-2026-900006')").first().click();
    await page.getByRole("button", { name: "Add action" }).click();
    await page.getByRole("button", { name: "Save action" }).click();

    await expect(page.locator("[role='alert']").first()).toBeVisible();
  });
});
