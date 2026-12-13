import { createHash } from "node:crypto";
import { issuesByField } from "@/lib/auth/schemas";
import { getSessionUser } from "@/lib/auth/session";
import { clientIp, sameOrigin, tooMany } from "@/lib/chat/http";
import { createRateLimiter } from "@/lib/checkout/rate-limit";
import { contactSchema } from "@/lib/contact/schema";
import { createAdminClient } from "@/lib/supabase/admin";

/** Per instance; the database enforces the shared per-hour limit too. */
const PER_HOUR = Number(process.env.CONTACT_RATE_LIMIT) || 5;
const limiter = createRateLimiter({ limit: PER_HOUR, windowMs: 60 * 60 * 1000 });

/** The IP is never stored, only a one-way hash used for rate limiting. */
function senderHash(ip: string) {
  return createHash("sha256").update(`contact-form:${ip}`).digest("hex");
}

/** POST /api/contact — the Contact us form; lands in Admin → Messages. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  const ip = clientIp(request.headers);
  const limit = limiter.check(ip);
  if (!limit.ok) return tooMany(limit.retryAfterSeconds);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = contactSchema.strict().safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Please check the highlighted fields.", fieldErrors: issuesByField(parsed.error) }, { status: 400 });
  }
  const c = parsed.data;
  // Bots fill the hidden field: answer as if it worked, store nothing.
  if (c.website.trim()) return Response.json({ ok: true }, { status: 201 });

  const user = await getSessionUser();
  const { error } = await createAdminClient().rpc("contact_submit", {
    p_user_id: user?.id ?? null,
    p_name: c.name,
    p_email: c.email,
    p_phone: c.phone,
    p_order_number: c.orderNumber,
    p_subject: c.subject,
    p_body: c.message,
    p_sender_hash: senderHash(ip),
    p_max_per_hour: PER_HOUR,
  });
  if (error) {
    if (error.message === "rate_limited") {
      return Response.json({ error: "You've sent several messages recently. Please wait an hour, or message us on WhatsApp." }, { status: 429 });
    }
    if (error.message === "invalid_contact_message") {
      return Response.json({ error: "Please check your details and try again." }, { status: 400 });
    }
    console.error("[api/contact] submit failed", error.code);
    return Response.json({ error: "We couldn't send your message. Please try again or message us on WhatsApp." }, { status: 500 });
  }
  return Response.json({ ok: true }, { status: 201 });
}
