import { test, expect } from "@playwright/test";
import { loginAs } from "../helpers/auth";
import { apiLogin, createTicketViaApi } from "../helpers/api";

test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "functional flow runs on desktop");
});

test.describe("Lab 4 Ticket Resolution & Concurrency E2E (E2E-04..E2E-06)", () => {
  test("E2E-04: resolve blocked until action+owner, then resolve -> close -> reopen clears advisory flag", async ({
    page,
    playwright,
  }) => {
    const reqApi = await apiLogin(playwright, "jennifer.anderson@example.com", "Requester123!");
    const ticket = await createTicketViaApi(reqApi, `E2E-04 Gate ${Date.now()}`);
    await reqApi.patch(`/api/tickets/${ticket.id}/resolved`);
    await reqApi.dispose();

    await loginAs(page, "alex.thompson@tiktockit.com", "Staff123!");
    await page.goto(`/queue/${ticket.id}`);

    // Claim + move to IN_PROGRESS
    await page.getByRole("button", { name: "Claim Ticket" }).click();
    await expect(page.locator("section[aria-label='Ticket Information']")).toContainText("Alex Thompson");

    await page.getByLabel(/Change Status/i).selectOption("IN_PROGRESS");
    await expect(page.getByTestId("ticket-status-badge")).toHaveText("IN PROGRESS");

    // Resolved is disabled and gate explanation is visible
    const resolvedOption = page.locator("#status option[value='RESOLVED']");
    await expect(resolvedOption).toBeDisabled();
    await expect(page.getByText(/To resolve: record at least one Action Taken/i)).toBeVisible();

    // Add an action -> Resolved becomes enabled
    await page.getByRole("button", { name: "Add action" }).click();
    await page.getByLabel(/Action Description/i).fill("Completed fix");
    await page.getByLabel(/^Result/i).fill("Verified working");
    await page.getByRole("button", { name: "Save action" }).click();
    await expect(page.getByText("Action saved")).toBeVisible();

    await page.getByLabel(/Change Status/i).selectOption("RESOLVED");
    await expect(page.getByTestId("ticket-status-badge")).toHaveText("RESOLVED");

    await page.getByLabel(/Change Status/i).selectOption("CLOSED");
    await expect(page.getByTestId("ticket-status-badge")).toHaveText("CLOSED");

    await page.getByLabel(/Change Status/i).selectOption("REOPENED");
    await expect(page.getByTestId("ticket-status-badge")).toHaveText("REOPENED");
    await expect(page.getByText(/indicated this problem appears resolved/i)).toHaveCount(0);
  });

  test("E2E-05: two browser contexts editing same ticket status trigger 409 conflict banner", async ({
    browser,
    playwright,
  }) => {
    const reqApi = await apiLogin(playwright, "jennifer.anderson@example.com", "Requester123!");
    const ticket = await createTicketViaApi(reqApi, `E2E-05 Conflict ${Date.now()}`);
    await reqApi.dispose();

    const ctx1 = await browser.newContext();
    const ctx2 = await browser.newContext();
    const page1 = await ctx1.newPage();
    const page2 = await ctx2.newPage();

    try {
      await loginAs(page1, "alex.thompson@tiktockit.com", "Staff123!");
      await loginAs(page2, "priya.patel@tiktockit.com", "Staff123!");

      await page1.goto(`/queue/${ticket.id}`);
      await page2.goto(`/queue/${ticket.id}`);
      await expect(page1.getByTestId("ticket-status-badge")).toHaveText("NEW");
      await expect(page2.getByTestId("ticket-status-badge")).toHaveText("NEW");

      // User 1 moves NEW -> OPEN
      await page1.getByLabel(/Change Status/i).selectOption("OPEN");
      await expect(page1.getByTestId("ticket-status-badge")).toHaveText("OPEN");

      // User 2 attempts NEW -> IN_PROGRESS with stale version
      await page2.getByLabel(/Change Status/i).selectOption("IN_PROGRESS");
      await expect(page2.locator(".conflict-banner")).toContainText(
        /This ticket was updated by someone else/i
      );

      // Reload picks up OPEN
      await page2.locator(".conflict-banner").getByRole("button", { name: "Reload" }).click();
      await expect(page2.getByTestId("ticket-status-badge")).toHaveText("OPEN");
    } finally {
      await ctx1.close();
      await ctx2.close();
    }
  });

  test("E2E-06: Requester calling status API directly gets 403 and ticket stays unchanged", async ({
    page,
    playwright,
  }) => {
    const reqApi = await apiLogin(playwright, "jennifer.anderson@example.com", "Requester123!");
    const ticket = await createTicketViaApi(reqApi, `E2E-06 Bypass ${Date.now()}`);
    await reqApi.dispose();

    await loginAs(page, "jennifer.anderson@example.com", "Requester123!");
    await page.goto(`/tickets/${ticket.id}`);

    const bypassRes = await page.request.patch(
      `http://localhost:3000/api/staff/tickets/${ticket.id}/status`,
      { data: { status: "OPEN", expectedVersion: 1 } }
    );
    expect(bypassRes.status()).toBe(403);
    await expect(page.locator("section[aria-label='Ticket Information']")).toContainText("NEW");
  });
});
