/**
 * Checkout validation — ONE schema used by the browser (inline errors) and
 * by POST /api/orders (authoritative). The database re-checks again.
 */
import { z } from "@/lib/z";
import { INTERNATIONAL_PAYMENT_METHODS, PAYMENT_METHODS } from "@/config/store";
import { HOME_COUNTRY, INTL_POSTAL, isCountryCode, normalizeIntlPhone } from "./countries";
import { normalizePkPhone } from "./phone";

export const PROVINCES = [
  "Sindh",
  "Punjab",
  "Khyber Pakhtunkhwa",
  "Balochistan",
  "Islamabad Capital Territory",
  "Gilgit-Baltistan",
  "Azad Jammu and Kashmir",
] as const;

/** Suggestions only — any city can be typed. */
export const CITY_SUGGESTIONS = [
  "Karachi", "Lahore", "Islamabad", "Rawalpindi", "Faisalabad", "Multan", "Peshawar", "Quetta",
  "Hyderabad", "Gujranwala", "Sialkot", "Sargodha", "Bahawalpur", "Sukkur", "Abbottabad", "Mardan",
];

const text = (min: number, max: number, label: string) =>
  z
    .string({ error: `Please enter your ${label}.` })
    .transform((s) => s.replace(/\s+/g, " ").trim())
    .pipe(
      z
        .string()
        .min(min, min <= 1 ? `Please enter your ${label}.` : `Please enter your full ${label}.`)
        .max(max, `Your ${label} is too long (max ${max} characters).`),
    );

/**
 * Field-by-field rules (used on blur in the browser). Rules that depend on
 * the country (phone, province, postal code) are applied by
 * `checkoutCustomerSchema` below.
 */
export const customerSchema = z.object({
  name: text(3, 120, "name").refine((s) => /\p{L}/u.test(s), "Please enter your full name."),
  country: z
    .string()
    .trim()
    .toUpperCase()
    .optional()
    .default(HOME_COUNTRY)
    .refine(isCountryCode, "Please choose your country."),
  phone: z.string({ error: "Please enter your mobile number." }).trim().min(1, "Please enter your mobile number.").max(30),
  email: z
    .string()
    .trim()
    .max(200)
    .transform((s) => s.toLowerCase())
    .pipe(z.union([z.literal(""), z.email("Please enter a valid email address or leave it empty.")]))
    .optional()
    .default(""),
  address: text(10, 400, "delivery address"),
  city: text(2, 80, "city"),
  province: z.string().trim().max(80, "Keep this under 80 characters.").optional().default(""),
  postalCode: z.string().trim().max(12, "Postal code is too long.").optional().default(""),
  notes: z.string().trim().max(500, "Notes can be up to 500 characters.").optional().default(""),
});

/** Phone, in the form the database stores, or the error to show. */
export function checkPhone(phone: string, country: string): { phone: string } | { error: string } {
  if (country === HOME_COUNTRY) {
    const pk = normalizePkPhone(phone);
    return pk ? { phone: pk } : { error: "Enter a valid Pakistani mobile number, e.g. 0300 1234567." };
  }
  const intl = normalizeIntlPhone(phone, country);
  return intl ? { phone: intl } : { error: "Enter a valid phone number for your country, with the country code, e.g. +44 7911 123456." };
}

export function checkPostalCode(postalCode: string, country: string): string | null {
  if (!postalCode) return null;
  if (country === HOME_COUNTRY) return /^\d{5}$/.test(postalCode) ? null : "Postal code must be 5 digits.";
  return INTL_POSTAL.test(postalCode) ? null : "Enter a valid postal code (letters, numbers, spaces or dashes).";
}

/** The whole customer block, with the country-dependent rules applied. */
export const checkoutCustomerSchema = customerSchema
  .superRefine(
    (c, ctx) => {
      const country = isCountryCode(c.country) ? c.country : null;
      if (country && typeof c.phone === "string") {
        const phone = checkPhone(c.phone, country);
        if ("error" in phone) ctx.addIssue({ code: "custom", path: ["phone"], message: phone.error });
      }
      if (country === HOME_COUNTRY && c.province && !(PROVINCES as readonly string[]).includes(c.province)) {
        ctx.addIssue({ code: "custom", path: ["province"], message: "Please choose a province from the list." });
      }
      const postal = country && typeof c.postalCode === "string" ? checkPostalCode(c.postalCode, country) : null;
      if (postal) ctx.addIssue({ code: "custom", path: ["postalCode"], message: postal });
    },
    // Run even when other fields failed, so every field error shows at once.
    { when: (payload) => typeof payload.value === "object" && payload.value !== null },
  )
  .transform((c) => {
    const phone = checkPhone(c.phone, c.country);
    return { ...c, phone: "phone" in phone ? phone.phone : c.phone };
  });
export type CustomerInput = z.input<typeof checkoutCustomerSchema>;
export type Customer = z.output<typeof checkoutCustomerSchema>;

export const cartItemsSchema = z
  .array(
    z.object({
      variantId: z.string().uuid(),
      quantity: z.number().int().min(1).max(10),
    }),
  )
  .min(1, "Your bag is empty.")
  .max(50);

export const couponCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .max(30)
  .regex(/^[A-Z0-9]*$/, "Coupon codes contain only letters and numbers.");

export const placeOrderSchema = z
  .object({
    customer: checkoutCustomerSchema,
    items: cartItemsSchema,
    paymentMethod: z.enum([...PAYMENT_METHODS, ...INTERNATIONAL_PAYMENT_METHODS], { error: "Please choose a payment method." }),
    couponCode: couponCodeSchema.optional().default(""),
  })
  .superRefine((o, ctx) => {
    const allowed: readonly string[] = o.customer.country === HOME_COUNTRY ? PAYMENT_METHODS : INTERNATIONAL_PAYMENT_METHODS;
    if (!allowed.includes(o.paymentMethod)) {
      ctx.addIssue({ code: "custom", path: ["paymentMethod"], message: "This payment method is not available for your country." });
    }
  });
export type PlaceOrderInput = z.input<typeof placeOrderSchema>;

/** Field → first error message, for inline form errors. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.filter((p) => p !== "customer").join(".");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}
