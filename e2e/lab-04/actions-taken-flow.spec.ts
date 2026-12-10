import { test, expect } from "@playwright/test";
import { loginAs } from "../helpers/auth";
import { apiLogin, createTicketViaApi } from "../helpers/api";

test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "functional flow runs on desktop");
});

test.describe("Lab 4 Actions Taken E2E (E2E-01..E2E-03)", () => {
  test("E2E-01: Staff A creates action, Staff B edits it, Requester sees it read-only with performer A", async ({
    page,
    playwright,
  }) => {
    const reqApi = await apiLogin(playwright, "jennifer.anderson@example.com", "Requester123!");
    const ticket = await createTicketViaApi(reqApi, `E2E-01 Actions ${Date.now()}`);
    await reqApi.dispose();

    // Staff A creates an action
    await loginAs(page, "alex.thompson@tiktockit.com", "Staff123!");
    await page.goto(`/queue/${ticket.id}`);
    await expect(page.getByRole("heading", { name: "Actions Taken" })).toBeVisible();

    await page.getByRole("button", { name: "Add action" }).click();
    await page.getByLabel(/Action Description/i).fill("Initial diagnostics by Alex");
    await page.getByLabel(/^Result/i).fill("Found loose connector");
    await page.getByLabel(/Follow-Up Required/i).check();
    await page.getByLabel(/Follow-up Note/i).fill("Recheck tomorrow");
    await page.getByRole("button", { name: "Save action" }).click();

    await expect(page.getByText("Action saved")).toBeVisible();
    await expect(page.locator("#actions-taken-section")).toContainText("Initial diagnostics by Alex");

    // Staff B edits the action
    await page.getByRole("button", { name: "Logout" }).click();
    await loginAs(page, "priya.patel@tiktockit.com", "Staff123!");
    await page.goto(`/queue/${ticket.id}`);
    await page.locator("#actions-taken-section").getByRole("button", { name: "Edit" }).first().click();
    await page.getByLabel(/Action Description/i).fill("Updated diagnostics by Priya");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Action updated")).toBeVisible();
    await expect(page.locator("#actions-taken-section")).toContainText("Updated diagnostics by Priya");
    await expect(page.locator("#actions-taken-section")).toContainText("Alex Thompson");

    // Requester sees read-only action with performer Alex Thompson
    await page.getByRole("button", { name: "Logout" }).click();
    await loginAs(page, "jennifer.anderson@example.com", "Requester123!");
    await page.goto(`/tickets/${ticket.id}`);
    const section = page.locator("#actions-taken-section");
    await expect(section).toContainText("Updated diagnostics by Priya");
    await expect(section).toContainText("Alex Thompson");
    await expect(section.getByRole("button", { name: "Add action" })).toHaveCount(0);
    await expect(section.getByRole("button", { name: "Edit" })).toHaveCount(0);
  });

  test("E2E-02: forced network failure keeps entered data and retry creates exactly one action", async ({
    page,
    playwright,
  }) => {
    const reqApi = await apiLogin(playwright, "jennifer.anderson@example.com", "Requester123!");
    const ticket = await createTicketViaApi(reqApi, `E2E-02 Retry ${Date.now()}`);
    await reqApi.dispose();

    await loginAs(page, "alex.thompson@tiktockit.com", "Staff123!");
    await page.goto(`/queue/${ticket.id}`);
    await page.getByRole("button", { name: "Add action" }).click();
    await page.getByLabel(/Action Description/i).fill("Idempotent action test");
    await page.getByLabel(/^Result/i).fill("Single row expected");

    let failOnce = true;
    await page.route(`**/api/staff/tickets/${ticket.id}/actions`, async (route) => {
      if (route.request().method() === "POST" && failOnce) {
        failOnce = false;
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: "Unable to save action" }),
        });
        return;
      }
      await route.continue();
    });

    await page.getByRole("button", { name: "Save action" }).click();
    await expect(
      page.getByText(/We couldn't save this action\. Your entries are kept/i)
    ).toBeVisible();
    await expect(page.getByLabel(/Action Description/i)).toHaveValue("Idempotent action test");

    // Retry succeeds
    await page.getByRole("button", { name: "Save action" }).click();
    await expect(page.getByText("Action saved")).toBeVisible();

    const actionsRes = await page.request.get(`http://localhost:3000/api/tickets/${ticket.id}/actions`);
    const actions = await actionsRes.json();
    expect(actions).toHaveLength(1);
  });

  test("E2E-03: inline validation errors appear on empty submit, and Closed ticket hides Add/Edit", async ({
    page,
    playwright,
  }) => {
    const reqApi = await apiLogin(playwright, "jennifer.anderson@example.com", "Requester123!");
    const ticket = await createTicketViaApi(reqApi, `E2E-03 Validation ${Date.now()}`);
    await reqApi.dispose();

    await loginAs(page, "alex.thompson@tiktockit.com", "Staff123!");
    await page.goto(`/queue/${ticket.id}`);
    await page.getByRole("button", { name: "Add action" }).click();
    await page.getByRole("button", { name: "Save action" }).click();

    await expect(page.getByText(/Action description is required/i)).toBeVisible();
    await expect(page.getByText(/Result is required/i)).toBeVisible();

    // Cancel the ticket -> Actions Taken becomes read-only
    await page.getByLabel(/Change Status/i).selectOption("CANCELLED");
    await expect(page.getByTestId("ticket-status-badge")).toHaveText("CANCELLED");
    await expect(page.getByText(/Reopen it to add or edit actions/i)).toBeVisible();
    await expect(page.getByRole("button", { name: "Add action" })).toHaveCount(0);
  });
});
