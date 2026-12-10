import { test, expect } from "@playwright/test";
import { loginAs } from "../helpers/auth";

test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "functional flow runs on desktop");
});

test.describe("Lab 4 Dashboards E2E (E2E-07..E2E-10)", () => {
  test("E2E-07: Staff dashboard cards match API counts and drill-down opens filtered queue", async ({
    page,
  }) => {
    await loginAs(page, "alex.thompson@tiktockit.com", "Staff123!");
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("heading", { name: /Welcome back, Alex/i })).toBeVisible();

    const dashRes = await page.request.get("http://localhost:3000/api/dashboard/staff");
    expect(dashRes.status()).toBe(200);
    const dash = await dashRes.json();

    const unassignedLink = page.getByRole("link", {
      name: new RegExp(`Unassigned.*${dash.metrics.unassigned.count}`, "i"),
    });
    await expect(unassignedLink).toBeVisible();
    await unassignedLink.click();
    await expect(page).toHaveURL(/\/queue\?ownerId=unassigned&statusGroup=active/);
    await expect(page.getByRole("heading", { name: "My Queue" })).toBeVisible();
  });

  test("E2E-08: Requester dashboard shows own metrics only and /queue is forbidden", async ({
    page,
  }) => {
    await loginAs(page, "jennifer.anderson@example.com", "Requester123!");
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("heading", { name: /Welcome back, Jennifer/i })).toBeVisible();

    await page.goto("/queue");
    await expect(page.getByText(/Access denied/i)).toBeVisible();

    const staffDashRes = await page.request.get("http://localhost:3000/api/dashboard/staff");
    expect(staffDashRes.status()).toBe(403);
  });

  test("E2E-09: zero-data Requester sees empty state and simulated API failure recovers via Retry", async ({
    page,
  }) => {
    await loginAs(page, "david.lee@example.com", "Requester123!");
    await expect(page.getByText(/You have no tickets yet/i)).toBeVisible();

    // Simulate 500 on next load and recover with Retry
    let shouldFail = true;
    await page.route("**/api/dashboard/requester", async (route) => {
      if (shouldFail) {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: "Unable to load dashboard" }),
        });
        return;
      }
      await route.continue();
    });

    await page.reload();
    await expect(page.getByText(/We couldn't load the dashboard/i)).toBeVisible();
    shouldFail = false;
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(page.getByText(/Welcome back, David/i)).toBeVisible();
  });

  test("E2E-10: Admin sees User accounts card and role navigation with Dashboard as home", async ({
    page,
  }) => {
    await loginAs(page, "admin@tiktockit.com", "Admin123!");
    await expect(page).toHaveURL(/\/dashboard/);
    const nav = page.getByRole("navigation", { name: /Main navigation/i });
    await expect(nav.getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: "My Queue" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Users" })).toBeVisible();

    const userCard = page.getByRole("link", { name: /User accounts/i });
    await expect(userCard).toBeVisible();
    await userCard.click();
    await expect(page).toHaveURL(/\/admin\/users/);
  });
});
