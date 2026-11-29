/**
 * Change password while signed in (My Account and Admin) — the store's main
 * way to change a password while no SMTP is configured — and the rule that
 * /reset-password only works from an emailed recovery link. Desktop + mobile.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createCustomer, signIn } from "./auth-helpers";
import { sql } from "./db";

const NEW_PASSWORD = "Fresh2027pass";

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
}

async function fill(page: Page, current: string, next: string, confirm = next) {
  const fields = [
    [page.getByLabel("Current password"), current],
    [page.getByLabel("New password", { exact: true }), next],
    [page.getByLabel("Confirm new password"), confirm],
  ] as const;
  // React resets the form after each answer (and once on hydration); make
  // sure nothing typed here was cleared by that before submitting.
  await expect(async () => {
    for (const [field, value] of fields) await field.fill(value);
    for (const [field, value] of fields) await expect(field).toHaveValue(value, { timeout: 300 });
  }).toPass({ timeout: 10_000 });
  // Wait for the Server Action's answer: the same error text may still be on
  // screen from the previous attempt.
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && /\/password$/.test(new URL(r.url()).pathname)),
    page.getByRole("button", { name: "Change password" }).click(),
  ]);
}

async function newDevice(browser: Browser) {
  const use = test.info().project.use;
  const ctx = await browser.newContext({ viewport: use.viewport ?? undefined, isMobile: use.isMobile, hasTouch: use.hasTouch });
  return { ctx, page: await ctx.newPage() };
}

async function expectSignInFails(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("form-message")).toHaveText("Email or password is incorrect.");
}

test("customer changes the password: validation, wrong current password, other devices signed out", async ({ page, browser }) => {
  const user = await createCustomer();
  const other = await newDevice(browser);
  await signIn(other.page, user.email, user.password, "/account");

  await signIn(page, user.email, user.password, "/account/profile");
  await page.getByRole("link", { name: "Change password" }).click();
  await expect(page).toHaveURL(/\/account\/password$/);
  await expect(page.getByRole("heading", { name: "Change password" })).toBeVisible();
  await axe(page);

  // Server-side validation (the form has noValidate).
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Enter your current password.")).toBeVisible();
  await expect(page.getByText("Use at least 8 characters.")).toBeVisible();

  await fill(page, user.password, NEW_PASSWORD, "Fresh2027pasS");
  await expect(page.getByText("Passwords do not match.")).toBeVisible();

  await fill(page, user.password, "lettersonly");
  await expect(page.getByText("Use at least one letter and one number.")).toBeVisible();

  await fill(page, user.password, user.password);
  await expect(page.getByText("Choose a new password that is different from your current one.")).toBeVisible();

  // Wrong current password: refused, and this browser stays signed in.
  await fill(page, "Wrong2026pass", NEW_PASSWORD);
  await expect(page.getByText("Your current password is incorrect.")).toBeVisible();
  await page.goto("/account");
  await expect(page).toHaveURL(/\/account$/);

  await page.goto("/account/password");
  await fill(page, user.password, NEW_PASSWORD);
  await expect(page.getByTestId("form-message")).toHaveText("Your password has been changed. Any other devices were signed out.");
  // The fields are cleared after success.
  await expect(page.getByLabel("Current password")).toHaveValue("");
  await axe(page);

  // This browser keeps working; the other device was signed out.
  await page.goto("/account/orders");
  await expect(page).toHaveURL(/\/account\/orders$/);
  await other.page.goto("/account");
  await expect(other.page).toHaveURL(/\/login\?next=%2Faccount$/);

  // Old password no longer works; the new one does.
  await expectSignInFails(other.page, user.email, user.password);
  await signIn(other.page, user.email, NEW_PASSWORD);
  await expect(other.page).toHaveURL(/\/account$/);
  await other.ctx.close();
});

test("admin changes the password from the admin menu and keeps admin access", async ({ page, browser }) => {
  const admin = await createCustomer({ name: "Store Owner" });
  await sql("update profiles set role = 'admin' where id = $1", [admin.id]);
  await signIn(page, admin.email, admin.password, "/admin");

  const menu = page.getByRole("navigation", { name: /admin/i });
  await menu.getByRole("link", { name: "Change password" }).click();
  await expect(page).toHaveURL(/\/admin\/password$/);
  // Fresh load for the accessibility scan (menu colours animate after a click).
  await page.goto("/admin/password");
  await expect(page.getByRole("heading", { level: 1, name: "Change password" })).toBeVisible();
  await axe(page);
  // No sideways scrolling on phones.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await fill(page, "Wrong2026pass", NEW_PASSWORD);
  await expect(page.getByText("Your current password is incorrect.")).toBeVisible();
  await fill(page, admin.password, NEW_PASSWORD);
  await expect(page.getByTestId("form-message")).toHaveText("Your password has been changed. Any other devices were signed out.");

  await page.goto("/admin");
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();

  const fresh = await newDevice(browser);
  await expectSignInFails(fresh.page, admin.email, admin.password);
  await signIn(fresh.page, admin.email, NEW_PASSWORD, "/admin");
  await expect(fresh.page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  await fresh.ctx.close();
});

test("customers cannot open the admin password page", async ({ page }) => {
  await page.goto("/admin/password");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fpassword$/);
  const user = await createCustomer();
  await signIn(page, user.email, user.password, "/admin/password");
  await expect(page).toHaveURL(/\/access-denied$/);
});

test("guessing the current password is rate-limited per account", async ({ page }) => {
  const user = await createCustomer();
  await signIn(page, user.email, user.password, "/account/password");
  for (let i = 0; i < 5; i++) {
    await fill(page, `Guess${i}2026x`, NEW_PASSWORD);
    await expect(page.getByText("Your current password is incorrect.")).toBeVisible();
  }
  // Even the right password is refused until the window passes.
  await fill(page, user.password, NEW_PASSWORD);
  await expect(page.getByTestId("form-message")).toHaveText("Too many attempts. Please wait a few minutes and try again.");
});

test("/reset-password is only for emailed reset links", async ({ page, context }) => {
  // Signed out: the page explains that the link has expired.
  await page.goto("/reset-password");
  await expect(page.getByText("Your reset link has expired or was already used.")).toBeVisible();

  // A normal password sign-in is sent to Change password (current password required)…
  const user = await createCustomer();
  await signIn(page, user.email, user.password);
  await page.goto("/reset-password");
  await expect(page).toHaveURL(/\/account\/password$/);

  // …also with a forged recovery cookie.
  const { origin, hostname } = new URL(page.url());
  await context.addCookies([{ name: "mft_recovery", value: "forged", domain: hostname, path: "/" }]);
  await page.goto("/reset-password");
  await expect(page).toHaveURL(/\/account\/password$/);
  expect(origin).toContain("localhost");
});
