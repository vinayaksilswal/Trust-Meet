import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const password = "test only long password 23!";
// Approving an expert happens in the operator console; this test does it straight in the local database.
const database = process.env.CONVIYA_TEST_DATABASE_URL;
const python = process.env.CONVIYA_TEST_PYTHON ?? ".venv/Scripts/python.exe";

function localDb(...args: string[]) {
  execFileSync(python, ["tests/e2e/local_db.py", ...args], { env: { ...process.env, DATABASE_URL: database } });
}

async function provision(page: Page, name: string) {
  const email = `${name.toLowerCase()}-${randomUUID().slice(0, 8)}@example.com`;
  await page.goto("/account/register");
  await page.getByLabel("Display name").fill(name);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(page).toHaveURL(/\/connect$/, { timeout: 20_000 });
  await page.getByLabel("Date of birth").fill("1990-06-15");
  await page.getByRole("button", { name: "Confirm and continue" }).click();
  await expect(page.getByRole("button", { name: /^Start/ })).toBeVisible();
  return email;
}

test("a client tops up, calls an approved expert over video and is charged by the minute", async ({ browser }) => {
  test.skip(!database, "Set CONVIYA_TEST_DATABASE_URL to the local database to run this test.");
  const expertContext = await browser.newContext({ permissions: ["camera", "microphone"] });
  const clientContext = await browser.newContext({ permissions: ["camera", "microphone"] });
  const meera = await expertContext.newPage();
  const ravi = await clientContext.newPage();
  try {
    const [expertEmail, clientEmail] = await Promise.all([provision(meera, "Meera"), provision(ravi, "Ravi")]);
    const name = `Meera ${randomUUID().slice(0, 4)}`;

    // Onboarding: apply, then wait for review.
    await meera.goto("/experts/studio");
    await meera.getByLabel("Name people will see").fill(name);
    await meera.getByLabel("Headline").fill("Interview coaching for new graduates");
    await meera.getByLabel("Category").selectOption("career");
    await meera.getByLabel("About you").fill("I help new graduates prepare for interviews, write better CVs and choose between offers with confidence.");
    await meera.getByLabel(/^Languages/).fill("English, Tamil");
    await meera.getByLabel(/^Qualifications/).fill("Ten years in campus hiring at a large IT firm.");
    await meera.getByLabel(/^UPI ID/).fill("meera.coach@okbank");
    await meera.getByLabel(/^Your rate per minute/).fill("10");
    await expect(meera.getByText("you earn ₹8 a minute")).toBeVisible();
    await meera.getByRole("checkbox").check();
    await meera.getByRole("button", { name: "Submit application" }).click();
    await expect(meera.getByText(/application is being reviewed/)).toBeVisible();

    localDb("approve", expertEmail);
    await expect(meera.getByRole("button", { name: "Go online" })).toBeVisible({ timeout: 10_000 });
    await meera.getByRole("button", { name: "Go online" }).click();
    await expect(meera.getByText("You are online")).toBeVisible();

    // The client needs five minutes of balance before calling.
    await ravi.goto("/experts");
    await ravi.getByRole("link", { name: new RegExp(name) }).click();
    await expect(ravi.getByText("You need at least ₹50")).toBeVisible();
    localDb("credit", clientEmail, "100");
    await ravi.reload();
    await ravi.getByRole("button", { name: "Call now · ₹10/min" }).click();
    await expect(ravi.getByRole("heading", { name: `Calling ${name}…` })).toBeVisible();

    await expect(meera.getByText("Ravi is calling")).toBeVisible({ timeout: 10_000 });
    await meera.getByRole("button", { name: "Accept" }).click();
    for (const page of [meera, ravi]) {
      await expect(page.getByText("Connected", { exact: true })).toBeVisible({ timeout: 20_000 });
      const remote = page.getByTestId("remote-video").locator("video");
      await expect(remote).toHaveCount(1, { timeout: 15_000 });
      await expect.poll(() => remote.evaluate(element => (element as HTMLVideoElement).videoWidth)).toBeGreaterThan(0);
    }
    await expect(ravi.getByText("Spent ₹10 · Balance ₹90")).toBeVisible();
    await expect(meera.getByText("You have earned ₹8 on this call")).toBeVisible();

    await ravi.getByRole("button", { name: "End conversation" }).click();
    await expect(ravi.getByRole("heading", { name: `Call with ${name} ended` })).toBeVisible();
    await ravi.getByRole("button", { name: "5 stars" }).click();
    await expect(ravi.getByText("Thanks for rating this call.")).toBeVisible();
    await expect(meera.getByRole("heading", { name: "Call with Ravi ended" })).toBeVisible({ timeout: 10_000 });

    await ravi.goto("/wallet");
    await expect(ravi.getByTestId("wallet-balance")).toHaveText("₹90");
  } finally {
    await Promise.all([expertContext.close(), clientContext.close()]);
  }
});
