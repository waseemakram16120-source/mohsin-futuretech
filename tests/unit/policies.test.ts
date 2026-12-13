import { describe, expect, it } from "vitest";
import { DEFAULT_POLICY_TEXT, PENDING_CLIENT_INFO, POLICY_PAGES, policies } from "@/config/policies";
import { mergeSettings } from "@/lib/catalog/mappers";
import { announcementText, fillVariables, hasPlaceholders, parsePolicy, policyText, splitPlaceholders } from "@/lib/policies";

describe("policy text format", () => {
  it("parses headings, bullets and paragraphs", () => {
    const blocks = parsePolicy("## One\n\nFirst line\ncontinued.\n\n- a\n- b [[To be confirmed: x]]\n\n# Two\nLast");
    expect(blocks.map((b) => b.type)).toEqual(["heading", "paragraph", "list", "heading", "paragraph"]);
    expect(blocks[1]).toEqual({ type: "paragraph", segments: [{ text: "First line continued.", placeholder: false }] });
    const list = blocks[2] as Extract<(typeof blocks)[number], { type: "list" }>;
    expect(list.items[1]).toEqual([
      { text: "b ", placeholder: false },
      { text: "To be confirmed: x", placeholder: true },
    ]);
  });

  it("never turns text into HTML", () => {
    const blocks = parsePolicy("<script>alert(1)</script>");
    expect(blocks).toEqual([{ type: "paragraph", segments: [{ text: "<script>alert(1)</script>", placeholder: false }] }]);
  });

  it("fills known {{variables}} and leaves unknown ones", () => {
    expect(fillVariables("Hi {{store_name}} {{nope}}", { store_name: "Shop" })).toBe("Hi Shop {{nope}}");
    expect(splitPlaceholders("no placeholder")).toEqual([{ text: "no placeholder", placeholder: false }]);
  });
});

describe("policy content (client requirements)", () => {
  const s = mergeSettings(null);

  it("has five separate pages", () => {
    expect(POLICY_PAGES.map((p) => p.path).sort()).toEqual(["/privacy", "/refund-policy", "/return-policy", "/shipping-policy", "/terms"]);
  });

  it("states the confirmed delivery times", () => {
    expect(policies.shippingTimes).toEqual({ pakistan: "8–12 working days", worldwide: "12–18 working days" });
    const text = policyText("shipping", s);
    expect(text).toContain("Pakistan: 8–12 working days");
    expect(text).toContain("Worldwide: 12–18 working days");
  });

  it("says the customer pays return shipping, in the return and refund policies", () => {
    expect(policyText("return", s)).toMatch(/customer pays the shipping cost of sending the item back/i);
    expect(policyText("refund", s)).toMatch(/Return shipping is paid by the customer/);
  });

  it("states the client's confirmed return and refund terms, with no placeholders left", () => {
    const ret = policyText("return", s);
    expect(ret).toContain("within 15 days of delivery");
    expect(ret).toContain("Used items cannot be returned.");
    expect(ret).toContain("unused and in their original condition");
    expect(ret).toMatch(/damaged.*exchange.*refund.*half \(50%\) of the delivery fee/s);
    const refund = policyText("refund", s);
    expect(refund).toContain("Orders in Pakistan: to your JazzCash or Easypaisa account.");
    expect(refund).toContain("Orders from other countries: by bank transfer.");
    expect(refund).toContain("Within 3–5 working days of the return parcel reaching us.");
    expect(refund).toMatch(/Cash on Delivery orders\n\nThe customer pays the delivery fee for sending the item back\. Your refund is made to your JazzCash or Easypaisa account\./);
    for (const key of ["return", "refund"] as const) expect(hasPlaceholders(DEFAULT_POLICY_TEXT[key])).toBe(false);
  });

  it("states worldwide shipping and payment, keeping customs as a placeholder", () => {
    const text = policyText("shipping", s);
    expect(text).toContain(
      "We ship worldwide. Shipping rates vary by country and are confirmed before payment. International customers pay by a secure payment link that we send after confirming the shipping fee (card payments coming soon).",
    );
    expect(DEFAULT_POLICY_TEXT.shipping).toContain("[[To be confirmed: who pays customs duties]]");
    const blocks = parsePolicy(text);
    const links = blocks.flatMap((b) => (b.type === "paragraph" ? b.segments : [])).filter((x) => x.href);
    expect(links).toEqual([{ text: "Contact us on WhatsApp", placeholder: false, href: `https://wa.me/${s.whatsapp}` }]);
    expect(PENDING_CLIENT_INFO).toHaveLength(2);
    expect(PENDING_CLIENT_INFO.every((q) => q.startsWith("Worldwide shipping"))).toBe(true);
  });

  it("links only to https or site pages; other links stay plain text", () => {
    expect(splitPlaceholders("See [terms](/terms) or [site](https://a.pk/x).")).toEqual([
      { text: "See ", placeholder: false },
      { text: "terms", placeholder: false, href: "/terms" },
      { text: " or ", placeholder: false },
      { text: "site", placeholder: false, href: "https://a.pk/x" },
      { text: ".", placeholder: false },
    ]);
    for (const bad of ["javascript:alert(1)", "http://a.pk", "//evil.com", "data:text/html,x"]) {
      expect(splitPlaceholders(`[x](${bad})`).some((seg) => seg.href)).toBe(false);
    }
  });

  it("uses the admin's text when set, with variables filled", () => {
    const custom = mergeSettings({ policy_return: "## Returns\nWithin 14 days. Email {{email}}.", support_email: "a@b.pk" });
    expect(policyText("return", custom)).toBe("## Returns\nWithin 14 days. Email a@b.pk.");
    expect(policyText("refund", custom)).toBe(policyText("refund", s)); // others keep defaults
  });

  it("builds the announcement line from settings or the default", () => {
    expect(announcementText(s)).toBe("Delivery across Pakistan in 8–12 working days · Worldwide shipping in 12–18 working days");
    expect(announcementText(mergeSettings({ announcement_text: "Sale now on" }))).toBe("Sale now on");
  });
});
