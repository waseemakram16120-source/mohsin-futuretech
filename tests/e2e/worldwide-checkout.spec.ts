/**
 * Worldwide orders (Phase 5): a customer abroad checks out with the payment
 * link only, the admin sets the shipping fee and pastes the link, the
 * customer pays and uploads the reference and receipt, the admin approves.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createCustomer, signIn } from "./auth-helpers";
import { sql } from "./db";

test.describe.configure({ mode: "serial", timeout: 90_000 });

const PRODUCT = "/products/leather-bifold-wallet"; // Rs 2,499
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);
const wcag = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

test.beforeAll(async () => {
  await sql("update product_variants set stock_quantity = 50 where product_id = (select id from products where slug = 'leather-bifold-wallet')");
});

async function addToBag(page: Page) {
  await page.goto(PRODUCT);
  const first = page.locator('input[type=radio][name^="size-"]:not([disabled])').first();
  const size = (await first.getAttribute("value"))!;
  await page.locator("label", { has: page.getByRole("radio", { name: size, exact: true }) }).click();
  await page.getByRole("button", { name: "Add to bag" }).first().click();
  await page.goto("/checkout");
}

async function fillUk(page: Page) {
  await page.getByLabel("Country", { exact: true }).selectOption("GB");
  await page.getByLabel("Full name", { exact: true }).fill("Sara Ahmed");
  await page.getByLabel("Mobile number", { exact: true }).fill("+44 7911 123456");
  await page.getByLabel("Delivery address", { exact: true }).fill("221B Baker Street, Marylebone");
  await page.getByLabel("City", { exact: true }).fill("London");
  await page.getByLabel(/State \/ region/).fill("Greater London");
  await page.getByLabel(/Postal code/).fill("NW1 6XE");
}

async function adminPage(browser: Browser) {
  const admin = await createCustomer({ name: "Store Manager" });
  await sql("update profiles set role = 'admin' where id = $1", [admin.id]);
  const info = test.info().project.use;
  const ctx = await browser.newContext({ viewport: info.viewport ?? undefined, isMobile: info.isMobile, hasTouch: info.hasTouch });
  const page = await ctx.newPage();
  await signIn(page, admin.email, admin.password, "/admin");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  return { page, ctx };
}

test("abroad, checkout offers only the payment link and shipping is to be confirmed", async ({ page }) => {
  await addToBag(page);
  // Pakistan works as before.
  await expect(page.getByRole("radio", { name: /Cash on Delivery/ })).toBeVisible();

  await fillUk(page);
  await expect(page.getByTestId("international-note")).toContainText("United Kingdom");
  await expect(page.getByRole("radio", { name: /Cash on Delivery/ })).toHaveCount(0);
  await expect(page.getByRole("radio", { name: /JazzCash/ })).toHaveCount(0);
  await expect(page.getByRole("radio", { name: /Easypaisa/ })).toHaveCount(0);
  await expect(page.getByRole("radio", { name: /Secure payment link/ })).toBeChecked();
  await expect(page.getByText("To be confirmed").filter({ visible: true }).first()).toBeVisible();

  // An incomplete number is refused.
  await page.getByLabel("Mobile number", { exact: true }).fill("07911 12");
  await page.getByLabel("Mobile number", { exact: true }).blur();
  await expect(page.locator("[id$=-phone-error]")).toContainText("valid phone number for your country");
  await page.getByLabel("Mobile number", { exact: true }).fill("+44 7911 123456");

  const results = await new AxeBuilder({ page }).withTags(wcag).analyze();
  expect(results.violations).toEqual([]);

  await page.getByRole("button", { name: /^Place order · / }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/orders\/MF-\d{6}-\d{5,}\?placed=1$/);
  const number = (await page.getByTestId("order-number").textContent())!.trim();
  await expect(page.getByTestId("payment-message")).toContainText("confirming the shipping fee");
  await expect(page.getByTestId("payment-link")).toHaveCount(0);
  const [row] = await sql<{ country: string; delivery_phone: string; shipping_pending: boolean; payment_method: string }>(
    "select country, delivery_phone, shipping_pending, payment_method from orders where order_number = $1",
    [number],
  );
  expect(row).toEqual({ country: "GB", delivery_phone: "+447911123456", shipping_pending: true, payment_method: "payment_link" });
});

test("admin sets fee and link, customer pays with the link, admin approves", async ({ page, browser }) => {
  await addToBag(page);
  await fillUk(page);
  await page.getByRole("button", { name: /^Place order · / }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/orders\/MF-\d{6}-\d{5,}\?placed=1$/);
  const number = (await page.getByTestId("order-number").textContent())!.trim();

  const { page: admin, ctx } = await adminPage(browser);
  await admin.goto("/admin/orders?region=intl");
  await expect(admin.getByRole("link", { name: number }).filter({ visible: true })).toBeVisible();

  await admin.goto(`/admin/orders/${number}`);
  const intl = admin.getByTestId("admin-intl");
  await expect(intl).toContainText("United Kingdom");
  await expect(intl.getByTestId("intl-whatsapp")).toHaveCount(0);
  await intl.getByTestId("fee-input").fill("6500");
  await intl.getByRole("button", { name: "Set shipping fee" }).click();
  await expect(intl.getByTestId("fee-message")).toContainText("Shipping fee saved");
  await intl.getByTestId("link-input").fill("http://not-secure.example");
  await intl.getByRole("button", { name: "Save link" }).click();
  await expect(intl.getByTestId("link-message")).toContainText("https://");
  await intl.getByTestId("link-input").fill("https://pay.example.com/i/abc123");
  await intl.getByRole("button", { name: "Save link" }).click();
  await expect(intl.getByTestId("link-message")).toContainText("Payment link saved");

  const wa = intl.getByTestId("intl-whatsapp");
  await expect(wa).toHaveAttribute("href", /^https:\/\/wa\.me\/447911123456\?text=/);
  // The page refreshes after saving; wait for the message to include the link.
  await expect(wa).toHaveAttribute("href", new RegExp(encodeURIComponent("https://pay.example.com/i/abc123").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  const text = decodeURIComponent((await wa.getAttribute("href"))!.split("?text=")[1]);
  expect(text).toContain("Rs 6,500");
  expect(text).toContain("Rs 8,999");
  expect(text).toContain("https://pay.example.com/i/abc123");
  expect(text).toContain(`/orders/${number}`);
  const results = await new AxeBuilder({ page: admin }).include("[data-testid=admin-intl]").withTags(wcag).analyze();
  expect(results.violations).toEqual([]);

  // Customer sees the new total and the link.
  await page.reload();
  await expect(page.getByTestId("payment-link")).toHaveAttribute("href", "https://pay.example.com/i/abc123");
  await expect(page.getByTestId("payment-link")).toContainText("Rs 8,999");
  // References are unique store-wide, so each device run uses its own.
  const ref = `PAYREF${Date.now().toString().slice(-8)}`;
  await page.getByLabel("Payment reference").fill(ref);
  await page.getByLabel("Payment receipt (screenshot)").setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Submit payment details" }).click();
  await expect(page.getByTestId("payment-message")).toContainText("Pending Verification");

  // Fee is locked now; admin approves the payment.
  await admin.reload();
  await expect(admin.getByTestId("fee-input")).toHaveCount(0);
  await expect(admin.getByTestId("payment-txn")).toHaveText(ref);
  await admin.getByRole("button", { name: "Approve payment" }).click();
  await expect(admin.getByTestId("review-message")).toContainText("Payment approved");

  await page.reload();
  await expect(page.getByTestId("payment-message")).toContainText("Payment approved");
  const [row] = await sql<{ status: string; payment_status: string; total_amount: string }>(
    "select status, payment_status, total_amount from orders where order_number = $1",
    [number],
  );
  expect(row).toEqual({ status: "confirmed", payment_status: "approved", total_amount: "8999.00" });
  await ctx.close();
});
