/**
 * Contact form validation — shared by the form and the API (pure,
 * unit-tested). The database re-checks lengths and formats.
 */
import { z } from "@/lib/z";

export const CONTACT_MESSAGE_MIN = 10;
export const CONTACT_MESSAGE_MAX = 2000;

const oneLine = (min: number, max: number, msg: string) =>
  z
    .string({ error: msg })
    .transform((s) => s.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(min, msg).max(max, `Keep it under ${max} characters.`));

export const contactSchema = z.object({
  name: oneLine(2, 80, "Enter your name."),
  email: z
    .string({ error: "Enter your email." })
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email, e.g. name@example.com.").max(254)),
  // Optional; Pakistani or international (customers may be abroad).
  phone: z
    .string()
    .optional()
    .default("")
    .transform((s, ctx) => {
      const trimmed = s.trim();
      if (!trimmed) return null;
      const plus = trimmed.startsWith("+") || trimmed.startsWith("00");
      const digits = trimmed.replace(/^00/, "").replace(/[\s().-]/g, "").replace(/^\+/, "");
      if (!/^[0-9]{7,15}$/.test(digits)) {
        ctx.addIssue({ code: "custom", message: "Enter a valid phone number, e.g. 0300 1234567 or +44 20 7946 0000." });
        return z.NEVER;
      }
      return plus ? `+${digits}` : digits;
    }),
  orderNumber: z
    .string()
    .optional()
    .default("")
    .transform((s) => s.trim().toUpperCase())
    .pipe(z.union([z.literal(""), z.string().regex(/^MF-\d{6}-\d{5,}$/, "Order numbers look like MF-261127-00031.")]))
    .transform((s) => s || null),
  subject: z
    .string()
    .optional()
    .default("")
    .transform((s) => s.replace(/\s+/g, " ").trim())
    .pipe(z.string().max(120, "Keep the subject under 120 characters."))
    .transform((s) => s || null),
  message: z
    .string({ error: "Write your message." })
    .transform((s) => s.replace(/\r\n?/g, "\n").trim())
    .pipe(
      z
        .string()
        .min(CONTACT_MESSAGE_MIN, `Write at least ${CONTACT_MESSAGE_MIN} characters.`)
        .max(CONTACT_MESSAGE_MAX, `Keep it under ${CONTACT_MESSAGE_MAX} characters.`),
    ),
  /** Honeypot: hidden from people; bots fill it in. */
  website: z.string().optional().default(""),
});

export type ContactInput = z.infer<typeof contactSchema>;

export const CONTACT_STATUSES = ["new", "read", "archived"] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number];
