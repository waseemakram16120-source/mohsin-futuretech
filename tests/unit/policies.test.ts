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
    expect(policyText("return", s)).toMatch(/customer pays the shipping cost of sending a return/i);
    expect(policyText("refund", s)).toMatch(/Return shipping is paid by the customer/);
  });

  it("keeps unconfirmed details as visible placeholders, not invented values", () => {
    expect(hasPlaceholders(DEFAULT_POLICY_TEXT.return)).toBe(true); // return window, excluded items
    expect(hasPlaceholders(DEFAULT_POLICY_TEXT.refund)).toBe(true); // method, timeline
    expect(DEFAULT_POLICY_TEXT.shipping).toContain("[[To be confirmed: list of countries]]");
    expect(DEFAULT_POLICY_TEXT.shipping).toContain("[[To be confirmed: worldwide shipping rate]]");
    // No made-up day counts for returns / refunds.
    expect(DEFAULT_POLICY_TEXT.return).not.toMatch(/within \d+ days/);
    expect(DEFAULT_POLICY_TEXT.refund).not.toMatch(/\d+\s*[–-]\s*\d+ working days/);
    expect(PENDING_CLIENT_INFO.length).toBeGreaterThanOrEqual(5);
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
