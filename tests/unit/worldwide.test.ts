import { describe, expect, it } from "vitest";
import { COUNTRIES, countryName, formatAnyPhone, isCountryCode, isInternational, normalizeIntlPhone } from "@/lib/checkout/countries";
import { checkPhone, checkPostalCode, placeOrderSchema } from "@/lib/checkout/schema";
import { customerWhatsappLink } from "@/lib/whatsapp";

const variant = "00000000-0000-4000-8000-000000000001";
const ukOrder = {
  customer: {
    name: "Sara Ahmed",
    country: "GB",
    phone: "07911 123456",
    address: "221B Baker Street, Marylebone",
    city: "London",
    province: "Greater London",
    postalCode: "NW1 6XE",
  },
  items: [{ variantId: variant, quantity: 1 }],
  paymentMethod: "payment_link",
};

describe("countries", () => {
  it("lists Pakistan first and every other country once", () => {
    expect(COUNTRIES[0]).toEqual({ code: "PK", name: "Pakistan" });
    expect(COUNTRIES.length).toBeGreaterThan(200);
    expect(new Set(COUNTRIES.map((c) => c.code)).size).toBe(COUNTRIES.length);
    expect(isCountryCode("GB")).toBe(true);
    expect(isCountryCode("XX")).toBe(false);
    expect(countryName("ae")).toBe("United Arab Emirates");
    expect(isInternational("PK")).toBe(false);
    expect(isInternational(null)).toBe(false);
    expect(isInternational("US")).toBe(true);
  });

  it("normalises international phones to E.164 and formats them back", () => {
    expect(normalizeIntlPhone("07911 123456", "GB")).toBe("+447911123456");
    expect(normalizeIntlPhone("+44 7911 123456", "GB")).toBe("+447911123456");
    expect(normalizeIntlPhone("+971 50 123 4567", "GB")).toBe("+971501234567");
    expect(normalizeIntlPhone("12345", "GB")).toBeNull();
    expect(normalizeIntlPhone("07911 123456", "XX")).toBeNull();
    expect(formatAnyPhone("+447911123456")).toBe("+44 7911 123456");
    expect(formatAnyPhone("03001234567")).toBe("0300 1234567");
  });
});

describe("country-aware checkout rules", () => {
  it("checks phones per country", () => {
    expect(checkPhone("0300-1234567", "PK")).toEqual({ phone: "03001234567" });
    expect(checkPhone("+44 7911 123456", "PK")).toHaveProperty("error");
    expect(checkPhone("+1 415 555 2671", "US")).toEqual({ phone: "+14155552671" });
    expect(checkPhone("0300", "US")).toHaveProperty("error");
  });

  it("checks postal codes per country", () => {
    expect(checkPostalCode("", "GB")).toBeNull();
    expect(checkPostalCode("75300", "PK")).toBeNull();
    expect(checkPostalCode("NW1 6XE", "PK")).not.toBeNull();
    expect(checkPostalCode("NW1 6XE", "GB")).toBeNull();
    expect(checkPostalCode("K1A-0B1", "CA")).toBeNull();
    expect(checkPostalCode("!!", "GB")).not.toBeNull();
  });

  it("accepts a worldwide order with the payment link only", () => {
    const r = placeOrderSchema.parse(ukOrder);
    expect(r.customer.country).toBe("GB");
    expect(r.customer.phone).toBe("+447911123456");
    expect(r.customer.province).toBe("Greater London");
    for (const m of ["cod", "jazzcash", "easypaisa"]) {
      const bad = placeOrderSchema.safeParse({ ...ukOrder, paymentMethod: m });
      expect(bad.success).toBe(false);
    }
  });

  it("keeps Pakistan on its own methods and province list", () => {
    const pk = { ...ukOrder, customer: { ...ukOrder.customer, country: "PK", phone: "03001234567", province: "Sindh", postalCode: "75300" } };
    expect(placeOrderSchema.safeParse({ ...pk, paymentMethod: "cod" }).success).toBe(true);
    expect(placeOrderSchema.safeParse({ ...pk, paymentMethod: "payment_link" }).success).toBe(false);
    expect(placeOrderSchema.safeParse({ ...pk, customer: { ...pk.customer, province: "Greater London" }, paymentMethod: "cod" }).success).toBe(false);
    // No country given means Pakistan, as before.
    const noCountry: Partial<typeof pk.customer> = { ...pk.customer };
    delete noCountry.country;
    expect(placeOrderSchema.parse({ ...pk, customer: noCountry, paymentMethod: "cod" }).customer.country).toBe("PK");
  });

  it("rejects an unknown country", () => {
    expect(placeOrderSchema.safeParse({ ...ukOrder, customer: { ...ukOrder.customer, country: "XX" } }).success).toBe(false);
  });
});

describe("customer WhatsApp links", () => {
  it("works for Pakistani and international numbers", () => {
    expect(customerWhatsappLink("03001234567", "Hi")).toBe("https://wa.me/923001234567?text=Hi");
    expect(customerWhatsappLink("+447911123456")).toBe("https://wa.me/447911123456");
    expect(customerWhatsappLink("12345")).toBeNull();
    expect(customerWhatsappLink(null)).toBeNull();
  });
});
