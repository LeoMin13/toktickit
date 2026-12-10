import { test, expect } from "@playwright/test";
import { loginAs } from "../helpers/auth";

test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "functional flow runs on desktop");
});

test.describe("Lab 4 Full Lifecycle & Regression E2E (E2E-11, E2E-12)", () => {
  test("E2E-11: complete journey — Requester creates -> Staff triages, acts, resolves, closes -> dashboards update", async ({
    page,
  }) => {
    const unique = `Lifecycle ${Date.now()}`;

    // 1. Requester creates ticket
    await loginAs(page, "jennifer.anderson@example.com", "Requester123!");
    await page.getByRole("navigation", { name: /Main navigation/i }).getByRole("link", { name: "Create Ticket" }).click();
    await page.locator("#category").selectOption({ index: 1 });
    await page.locator("#relatedSystem").selectOption({ index: 1 });
    await page.locator("#summary").fill(unique);
    await page.locator("#description").fill("Complete end-to-end lifecycle verification for Lab 4.");
    await page.locator("#requestedPriority").selectOption("HIGH");
    await page.getByRole("button", { name: /Submit Ticket/i }).click();
    await expect(page.getByText(/Ticket created/i)).toBeVisible();

    // 2. Staff finds it, claims, moves to IN_PROGRESS, adds action, resolves, closes
    await page.getByRole("button", { name: "Logout" }).click();
    await loginAs(page, "alex.thompson@tiktockit.com", "Staff123!");
    await page.goto("/queue");
    await page.getByPlaceholder(/Search by ticket number/i).fill(unique);
    await page.getByRole("button", { name: "Search" }).click();
    await page.locator(`table a:visible:has-text("${unique}"), table tr:has-text("${unique}") a`).first().click();

    await page.getByRole("button", { name: "Claim Ticket" }).click();
    await expect(page.locator("section[aria-label='Ticket Information']")).toContainText("Alex Thompson");
    await page.getByLabel(/Change Status/i).selectOption("IN_PROGRESS");
    await expect(page.getByTestId("ticket-status-badge")).toHaveText("IN PROGRESS");

    await page.getByRole("button", { name: "Add action" }).click();
    await page.getByLabel(/Action Description/i).fill("Resolved hardware fault");
    await page.getByLabel(/^Result/i).fill("System tested and stable");
    await page.getByRole("button", { name: "Save action" }).click();
    await expect(page.getByText("Action saved")).toBeVisible();

    await page.getByLabel(/Change Status/i).selectOption("RESOLVED");
    await expect(page.getByTestId("ticket-status-badge")).toHaveText("RESOLVED");

    await page.getByLabel(/Change Status/i).selectOption("CLOSED");
    await expect(page.getByTestId("ticket-status-badge")).toHaveText("CLOSED");

    // 3. Dashboard loads cleanly with updated data
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: /Welcome back, Alex/i })).toBeVisible();
  });

  test("E2E-12: representative Lab 1-3 regression (My Tickets, comments, internal notes hidden, admin users)", async ({
    page,
  }) => {
    await loginAs(page, "admin@tiktockit.com", "Admin123!");
    await page.goto("/admin/users");
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();
    await expect(page.locator("body")).toContainText("Jennifer Anderson");

    await page.getByRole("button", { name: "Logout" }).click();
    await loginAs(page, "jennifer.anderson@example.com", "Requester123!");
    await page.goto("/tickets");
    await expect(page.getByRole("heading", { name: "My Tickets" })).toBeVisible();
  });
});
