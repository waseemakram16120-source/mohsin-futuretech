/**
 * Phase 4: home page features strip — four cards that fade/slide in on
 * scroll, never animate with reduced motion, and are never left hidden.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const strip = (page: import("@playwright/test").Page) => page.getByRole("region", { name: "Why shop with us" });

test("shows the four feature cards with real details", async ({ page }) => {
  await page.goto("/");
  const cards = strip(page).getByTestId("feature-card");
  await expect(cards).toHaveCount(4);
  await expect(strip(page).getByRole("heading", { level: 3 })).toHaveText([
    "Delivery across Pakistan",
    "Worldwide shipping",
    "Pay your way",
    "Live chat",
  ]);
  await expect(cards.nth(0)).toContainText("8–12 working days");
  await expect(cards.nth(1)).toContainText("12–18 working days");
  await expect(cards.nth(2)).toContainText("Cash on Delivery");
  await expect(strip(page).locator("img")).toHaveCount(0);
  // Check contrast in the resting state, once every card has faded in.
  for (const card of await cards.all()) {
    await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await expect.poll(() => card.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1);
  }
  await strip(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
  const results = await new AxeBuilder({ page }).include('[data-testid="features-strip"]').withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);
});

test("cards never fade (full text contrast) and end in place after scrolling", async ({ page }) => {
  await page.goto("/");
  for (const card of await strip(page).getByTestId("feature-card").all()) {
    expect(await card.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  }
  const last = strip(page).getByTestId("feature-card").last();
  await last.scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 400);
  await last.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect.poll(() => last.evaluate((el) => getComputedStyle(el).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
});

test("no animation for visitors who prefer reduced motion", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto("/");
  for (const card of await strip(page).getByTestId("feature-card").all()) {
    const style = await card.evaluate((el) => ({ name: getComputedStyle(el).animationName, opacity: getComputedStyle(el).opacity }));
    expect(style).toEqual({ name: "none", opacity: "1" });
  }
  await ctx.close();
});

test("Start a chat opens the live chat; shipping links reach the policy", async ({ page }) => {
  await page.goto("/");
  await strip(page).getByRole("button", { name: "Start a chat" }).click();
  await expect(page.getByRole("dialog", { name: /Chat with/ })).toBeVisible();
  await page.getByRole("button", { name: "Close chat" }).click();

  await strip(page).getByRole("link", { name: "International shipping" }).click();
  await expect(page).toHaveURL(/\/shipping-policy#worldwide-shipping$/);
  await expect(page.locator("#worldwide-shipping")).toHaveText("Worldwide shipping");
});
