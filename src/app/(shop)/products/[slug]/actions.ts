"use server";

import { revalidatePath } from "next/cache";
import { issuesByField } from "@/lib/auth/schemas";
import { getSessionUser } from "@/lib/auth/session";
import { createRateLimiter } from "@/lib/checkout/rate-limit";
import { REVIEW_ERRORS, reviewInputSchema } from "@/lib/reviews/schema";
import { createClient } from "@/lib/supabase/server";

export interface ReviewResult {
  ok: boolean;
  message: string;
  errors?: Record<string, string>;
}

const limiter = createRateLimiter({ limit: Number(process.env.REVIEW_RATE_LIMIT) || 10, windowMs: 60 * 60 * 1000 });

/** Write or edit the signed-in customer's review (goes to admin approval). */
export async function submitReview(input: unknown): Promise<ReviewResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: REVIEW_ERRORS.sign_in_required };
  const limit = limiter.check(user.id);
  if (!limit.ok) return { ok: false, message: "You've sent several reviews recently. Please try again later." };
  const parsed = reviewInputSchema.strict().safeParse(input);
  if (!parsed.success) return { ok: false, message: "Please check the highlighted fields.", errors: issuesByField(parsed.error) };
  const r = parsed.data;
  const { error } = await (await createClient()).rpc("submit_review", {
    p_product_id: r.productId,
    p_rating: r.rating,
    p_title: r.title,
    p_body: r.body,
  });
  if (error) {
    const known = REVIEW_ERRORS[error.message];
    if (!known) console.error("[reviews] submit failed", error.code);
    return { ok: false, message: known ?? "We couldn't save your review. Please try again." };
  }
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Thank you! Your review will appear after the store approves it." };
}
