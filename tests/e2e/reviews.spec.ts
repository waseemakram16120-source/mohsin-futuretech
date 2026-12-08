/**
 * Phase 3: product reviews — only customers with a DELIVERED order can
 * review; reviews show only after an admin approves them; admins can hide.
 */
import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createCustomer, signIn } from "./auth-helpers";
import { sql } from "./db";

const wcag = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const SLUG = "leather-belt";

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(wcag).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
}

/** A customer account with an order for the product, in `status`. */
async function customerWithOrder(name: string, status: "shipped" | "delivered") {
  const user = await createCustomer({ name });
  const [v] = await sql<{ id: string }>(
    "select v.id from product_variants v join products p on p.id = v.product_id where p.slug = $1 and v.is_active and v.stock_quantity > 0 order by v.sku limit 1",
    [SLUG],
  );
  const [{ r }] = await sql<{ r: { order_id: string } }>("select public.place_order($1, $2, $3, 'cod', null) as r", [
    user.id,
    { name, phone: "03001112233", address: "House 1, Street 2, Saddar", city: "Karachi" },
    JSON.stringify([{ variant_id: v.id, quantity: 1 }]),
  ]);
  await sql("update orders set status = $2 where id = $1", [r.order_id, status]);
  return user;
}

test("signed-out shoppers and customers without a delivered order cannot review", async ({ page }) => {
  await page.goto(`/products/${SLUG}`);
  const section = page.getByRole("region", { name: "Customer reviews" });
  await expect(section.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", /\/login\?next=/);
  await expect(section.getByRole("form", { name: "Write a review" })).toHaveCount(0);

  const shipped = await customerWithOrder("Not Yet Delivered", "shipped");
  await signIn(page, shipped.email, shipped.password, `/products/${SLUG}`);
  await expect(section).toContainText("once an order containing it has been delivered");
  await expect(section.getByRole("form", { name: "Write a review" })).toHaveCount(0);
});

test("delivered customer reviews → pending → admin approves → shown with average; admin hides it", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const tag = randomUUID().slice(0, 6);
  const buyer = await customerWithOrder("Hina Qureshi", "delivered");
  await signIn(page, buyer.email, buyer.password, `/products/${SLUG}`);
  const form = page.getByRole("form", { name: "Write a review" });
  await expect(form).toBeVisible();
  await expect(page).toHaveTitle(/Leather Belt/i);
  await axe(page);

  // Validation.
  await form.getByRole("button", { name: "Submit review" }).click();
  await expect(form.getByText("Choose a star rating.")).toBeVisible();
  await expect(form.getByText("Write at least 10 characters.")).toBeVisible();

  const body = `Soft leather and a solid buckle ${tag}.`;
  await form.getByLabel("4 stars — Very good").check({ force: true });
  await form.getByLabel("Title (optional)").fill("Good belt");
  await form.getByLabel("Your review").fill(body);
  await form.getByRole("button", { name: "Submit review" }).click();
  await expect(page.getByTestId("review-message")).toContainText("after the store approves it");
  await expect(page.getByTestId("my-review-status")).toContainText("waiting for approval");

  // Not public yet.
  const anon = await browser.newContext();
  const shopper = await anon.newPage();
  await shopper.goto(`/products/${SLUG}`);
  await expect(shopper.getByText(body)).toHaveCount(0);

  // Admin approves.
  const adminCtx = await browser.newContext();
  const admin = await adminCtx.newPage();
  const a = await createCustomer({ name: "Review Admin" });
  await sql("update profiles set role = 'admin' where id = $1", [a.id]);
  await signIn(admin, a.email, a.password, "/admin/reviews");
  const row = admin.getByTestId("admin-review").filter({ hasText: body });
  await expect(row).toContainText("Hina Q.");
  await expect(row).toContainText(buyer.email);
  await expect(admin).toHaveTitle(/Reviews/i);
  await axe(admin);
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(admin.getByTestId("admin-review").filter({ hasText: body })).toHaveCount(0);

  // Public: product page with average, and the home page section.
  await shopper.goto(`/products/${SLUG}`);
  const review = shopper.getByTestId("review").filter({ hasText: body });
  await expect(review).toContainText("Hina Q. · Verified purchase");
  await expect(review.getByRole("img", { name: "4 out of 5 stars" })).toBeVisible();
  await expect(shopper.getByTestId("rating-summary")).toBeVisible();
  const ld = await shopper.locator('script[type="application/ld+json"]').first().textContent();
  expect(JSON.parse(ld ?? "{}").aggregateRating?.reviewCount).toBeGreaterThanOrEqual(1);
  await shopper.goto("/");
  await expect(shopper.getByTestId("home-reviews")).toContainText(body);

  // Admin hides it: gone from the site.
  await admin.goto("/admin/reviews?status=approved");
  await admin.getByTestId("admin-review").filter({ hasText: body }).getByRole("button", { name: "Hide" }).click();
  await expect(admin.getByTestId("admin-review").filter({ hasText: body })).toHaveCount(0);
  await shopper.goto(`/products/${SLUG}`);
  await expect(shopper.getByText(body)).toHaveCount(0);

  await anon.close();
  await adminCtx.close();
});
