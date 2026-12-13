/**
 * Phase 1 of the December 2026 requirements: separate policy pages, the
 * contact form (→ Admin → Messages), shipping info on product pages and the
 * announcement line.
 */
import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createCustomer, signIn } from "./auth-helpers";
import { sql } from "./db";

const wcag = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

const POLICIES = [
  ["Shipping policy", "/shipping-policy"],
  ["Return policy", "/return-policy"],
  ["Refund policy", "/refund-policy"],
  ["Privacy policy", "/privacy"],
  ["Terms & conditions", "/terms"],
] as const;

for (const [title, path] of POLICIES) {
  test(`${title} page renders, links the others and has no WCAG violations`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByTestId("policy-draft")).toHaveCount(0);
    const others = page.getByRole("navigation", { name: "Other policies" });
    for (const [t, p] of POLICIES) if (p !== path) await expect(others.getByRole("link", { name: t })).toHaveAttribute("href", p);
    const results = await new AxeBuilder({ page }).withTags(wcag).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
}

test("shipping policy shows the confirmed times, worldwide shipping and the customs placeholder", async ({ page }) => {
  await page.goto("/shipping-policy");
  const content = page.getByTestId("policy-content");
  await expect(content).toContainText("Pakistan: 8–12 working days");
  await expect(content).toContainText("Worldwide: 12–18 working days");
  await expect(content).toContainText("Rs 250");
  await expect(content).toContainText("We ship worldwide. Shipping rates vary by country and are confirmed before payment.");
  await expect(content).toContainText("pay by a secure payment link that we send after confirming the shipping fee (card payments coming soon)");
  await expect(content.getByRole("link", { name: "Contact us on WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/92\d{10}$/);
  await expect(content.getByTestId("policy-placeholder")).toHaveText(["To be confirmed: who pays customs duties"]);
});

test("return and refund policies show the client's confirmed terms", async ({ page }) => {
  await page.goto("/return-policy");
  const ret = page.getByTestId("policy-content");
  await expect(ret).toContainText("You can request a return within 15 days of delivery.");
  await expect(ret).toContainText("the customer pays the shipping cost of sending the item back to us.");
  await expect(ret).toContainText("you pay half (50%) of the delivery fee");
  await expect(page.getByTestId("policy-placeholder")).toHaveCount(0);
  await page.goto("/refund-policy");
  const refund = page.getByTestId("policy-content");
  await expect(refund).toContainText("Return shipping is paid by the customer");
  await expect(refund).toContainText("Within 3–5 working days of the return parcel reaching us.");
  await expect(page.getByTestId("policy-placeholder")).toHaveCount(0);
});

test("the old Shipping & returns address redirects to the shipping policy", async ({ page }) => {
  await page.goto("/shipping-returns");
  await expect(page).toHaveURL(/\/shipping-policy$/);
});

test("footer links every policy page", async ({ page }) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  for (const [title, path] of POLICIES) await expect(footer.getByRole("link", { name: title }).first()).toHaveAttribute("href", path);
});

test("announcement line mentions Pakistan and worldwide delivery", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("announcement")).toHaveText(
    "Delivery across Pakistan in 8–12 working days · Worldwide shipping in 12–18 working days",
  );
});

test("product page has a Shipping & returns section with policy links", async ({ page }) => {
  await page.goto("/products/leather-belt");
  const section = page.getByTestId("shipping-returns");
  await section.getByText("Shipping & returns").click();
  await expect(section).toContainText("8–12 working days");
  await expect(section).toContainText("12–18 working days");
  await expect(section).toContainText("Return shipping is paid by the customer.");
  await expect(section.getByRole("link", { name: "Return policy" })).toHaveAttribute("href", "/return-policy");
  await expect(section.getByRole("link", { name: "Refund policy" })).toHaveAttribute("href", "/refund-policy");
  await expect(section.getByRole("link", { name: "Shipping policy" })).toHaveAttribute("href", "/shipping-policy");
});

test("contact page: store details, validation, and the message reaches Admin → Messages", async ({ page, browser }) => {
  await page.goto("/contact");
  await expect(page.getByRole("link", { name: "support@example.com" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /^WhatsApp \+92/ })).toBeVisible();
  const form = page.getByRole("form", { name: "Contact form" });

  await form.getByRole("button", { name: "Send message" }).click();
  await expect(form.getByText("Enter your name.")).toBeVisible();
  await expect(form.getByText(/Enter a valid email/)).toBeVisible();

  const subject = `Dubai order ${randomUUID().slice(0, 6)}`;
  await form.getByLabel("Your name").fill("Sara Ahmed");
  await form.getByLabel("Email").fill("sara@example.com");
  await form.getByLabel("Phone or WhatsApp (optional)").fill("+971 50 123 4567");
  await form.getByLabel("Subject (optional)").fill(subject);
  await form.getByLabel("Message").fill("Do you ship jackets to Dubai?");
  await form.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByTestId("contact-message")).toContainText("your message has been sent");
  await expect(form.getByLabel("Message")).toHaveValue("");

  const [row] = await sql<{ status: string; phone: string }>("select status, phone from contact_messages where subject = $1", [subject]);
  expect(row).toEqual({ status: "new", phone: "+971501234567" });

  // Admin sees it, archives it.
  const ctx = await browser.newContext();
  const admin = await ctx.newPage();
  const user = await createCustomer({ name: "Inbox Admin" });
  await sql("update profiles set role = 'admin' where id = $1", [user.id]);
  await signIn(admin, user.email, user.password, "/admin/messages?tab=contact");
  const item = admin.getByTestId("contact-row").filter({ hasText: subject });
  await expect(item).toContainText("Do you ship jackets to Dubai?");
  await expect(item.getByRole("link", { name: "Reply by email" })).toHaveAttribute("href", /^mailto:sara@example\.com/);
  const results = await new AxeBuilder({ page: admin }).withTags(wcag).analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
  await item.getByRole("button", { name: "Archive" }).click();
  await expect(admin.getByTestId("contact-row").filter({ hasText: subject })).toHaveCount(0);
  await admin.getByRole("link", { name: "Archived" }).click();
  await expect(admin.getByTestId("contact-row").filter({ hasText: subject })).toBeVisible();
  await ctx.close();
});

test("contact API refuses other origins and unknown fields", async ({ request }) => {
  const other = await request.post("/api/contact", {
    headers: { Origin: "https://evil.example" },
    data: { name: "A B", email: "a@b.pk", message: "hello there!" },
  });
  expect(other.status()).toBe(403);
  const extra = await request.post("/api/contact", { data: { name: "A B", email: "a@b.pk", message: "hello there!", status: "read" } });
  expect(extra.status()).toBe(400);
});
