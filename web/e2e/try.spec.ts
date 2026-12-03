import { expect, test } from "@playwright/test";
import { freshEmail } from "./helpers";

/** Free practice without an account (/try) on a phone: nothing covers the first questions, the
 * result shows weak topics, and the account form is right there. */
test("a visitor answers the sample questions on a phone and signs up from the result", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/try?lang=en&canton=zh");
  await expect(page.getByText(/Question 1 of 30/)).toBeVisible();
  await expect(page.locator(".pass-bar")).toHaveCount(0);

  for (let i = 1; i <= 30; i += 1) {
    await expect(page.getByText(new RegExp(`Question ${i} of 30`))).toBeVisible();
    if (i === 10) await expect(page.locator(".pass-bar")).toHaveCount(0);
    await page.getByRole("radio").first().click();
    await page.getByRole("button", { name: "Check answer" }).click();
    await page.getByRole("button", { name: i < 30 ? "Next question" : "See your result" }).click();
  }

  await expect(page.getByText(/You got \d+ of 30 right/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Topics to practise next" })).toBeVisible();
  await expect(page.locator(".try-weak li").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Next step: take a free mock test" })).toBeVisible();

  await page.getByLabel("Email address").fill(freshEmail("try"));
  await page.getByLabel(/I am 16 or older and accept/).check();
  await page.getByRole("button", { name: "Create a free account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
});

test("the sign-up page asks for the canton only when the link does not name it", async ({ page }) => {
  await page.goto("/signup?lang=en");
  await expect(page.getByLabel("Canton")).toBeVisible();
  await page.goto("/signup?lang=en&canton=ch");
  await expect(page.getByLabel("Canton")).toBeHidden();
  await page.getByText("More settings: language, canton, password").click();
  await expect(page.getByLabel("Canton")).toHaveValue("ch");
});
