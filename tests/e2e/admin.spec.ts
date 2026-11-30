import axe from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// The admin role can only be granted from the operator CLI, so this test runs when an admin
// account is supplied: CONVIYA_TEST_ADMIN_EMAIL and CONVIYA_TEST_ADMIN_PASSWORD.
const email = process.env.CONVIYA_TEST_ADMIN_EMAIL;
const password = process.env.CONVIYA_TEST_ADMIN_PASSWORD;

test("visitors cannot see the admin portal", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("every admin section is accessible", async ({ page }) => {
  test.skip(!email || !password, "Set CONVIYA_TEST_ADMIN_EMAIL and CONVIYA_TEST_ADMIN_PASSWORD to run.");
  await page.goto("/account/login");
  await page.getByLabel("Email address").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Operations" })).toBeVisible();
  for (const name of ["Overview", "System health", "Users", "Communities", "Billing", "Site controls", "Audit log"]) {
    await page.getByRole("tab", { name }).click();
    await expect(page.getByRole("tab", { name })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText(/^Loading/)).toHaveCount(0);
    const { violations } = await new axe({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(violations, name).toEqual([]);
  }
});
