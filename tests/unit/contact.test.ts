import { describe, expect, it } from "vitest";
import { contactSchema } from "@/lib/contact/schema";
import { settingsInputSchema } from "@/lib/admin/schemas";

const ok = { name: "  Sara   Ahmed ", email: " Sara@Example.COM ", message: "Do you ship to Dubai?" };

describe("contact form schema", () => {
  it("accepts and normalises a minimal message", () => {
    const r = contactSchema.parse(ok);
    expect(r).toMatchObject({ name: "Sara Ahmed", email: "sara@example.com", phone: null, orderNumber: null, subject: null, website: "" });
  });

  it("accepts Pakistani and international phone numbers", () => {
    expect(contactSchema.parse({ ...ok, phone: "0300 1234567" }).phone).toBe("03001234567");
    expect(contactSchema.parse({ ...ok, phone: "+44 20 7946 0000" }).phone).toBe("+442079460000");
    expect(contactSchema.parse({ ...ok, phone: "00971 50 123 4567" }).phone).toBe("+971501234567");
    expect(contactSchema.safeParse({ ...ok, phone: "12ab" }).success).toBe(false);
  });

  it("rejects short or long messages, bad emails and bad order numbers", () => {
    expect(contactSchema.safeParse({ ...ok, message: "hi" }).success).toBe(false);
    expect(contactSchema.safeParse({ ...ok, message: "x".repeat(2001) }).success).toBe(false);
    expect(contactSchema.safeParse({ ...ok, email: "nope" }).success).toBe(false);
    expect(contactSchema.safeParse({ ...ok, orderNumber: "123" }).success).toBe(false);
    expect(contactSchema.parse({ ...ok, orderNumber: "mf-261127-00031" }).orderNumber).toBe("MF-261127-00031");
  });

  it("rejects unknown fields when strict (API)", () => {
    expect(contactSchema.strict().safeParse({ ...ok, role: "admin" }).success).toBe(false);
  });
});

describe("settings: announcement and policies", () => {
  const base = {
    storeName: "Shop", supportPhone: "", supportEmail: "", whatsapp: "", storeAddress: "",
    deliveryCharge: "250", freeDeliveryMin: "5000", lowStockThreshold: "5",
    easypaisaName: "", easypaisaNumber: "", jazzcashName: "", jazzcashNumber: "",
  };

  it("leaves them unchanged when not sent", () => {
    const r = settingsInputSchema.parse(base);
    expect(r.announcementText).toBeUndefined();
    expect(r.policyReturn).toBeUndefined();
  });

  it("empty means default (null); text is kept with line breaks", () => {
    const r = settingsInputSchema.parse({ ...base, announcementText: "  ", policyReturn: "## A\r\n- b\u0007" });
    expect(r.announcementText).toBeNull();
    expect(r.policyReturn).toBe("## A\n- b");
  });

  it("limits lengths", () => {
    expect(settingsInputSchema.safeParse({ ...base, announcementText: "x".repeat(161) }).success).toBe(false);
    expect(settingsInputSchema.safeParse({ ...base, policyTerms: "x".repeat(20001) }).success).toBe(false);
  });
});
