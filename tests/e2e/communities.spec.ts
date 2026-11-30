import axe from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const audit = (page: import("@playwright/test").Page) =>
  new axe({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();

for (const width of [390, 1280]) {
  test(`communities are accessible to visitors at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/communities");
    await expect(page.getByRole("heading", { name: "Find your people" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Cricket Adda" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect((await audit(page)).violations).toEqual([]);

    await page.getByRole("link", { name: "Cricket Adda" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Cricket Adda" })).toBeVisible();
    // Posts are for signed-in adults; visitors are invited to join instead.
    await expect(page.getByRole("link", { name: "Join free" }).last()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect((await audit(page)).violations).toEqual([]);
  });
}

test("an invite link leads to sign-up", async ({ page }) => {
  await page.goto("/invite/abcd2345");
  await expect(page.getByRole("heading", { name: "Your friend wants you on Trust Meet" })).toBeVisible();
  expect((await audit(page)).violations).toEqual([]);
  expect(await page.evaluate(() => window.localStorage.getItem("trust-meet-ref"))).toBe("abcd2345");
});
