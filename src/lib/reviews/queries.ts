import "server-only";

import { getSessionUser } from "@/lib/auth/session";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";
import { toReview, toSummary, type RatingSummary, type Review, type ReviewStatus } from "./schema";

const REVIEW_SELECT = "id, rating, title, body, author_name, created_at";

/** Approved reviews and their average (public, cached like the catalogue). */
export async function getProductReviews(productId: string): Promise<{ reviews: Review[]; summary: RatingSummary }> {
  try {
    const client = createPublicClient();
    const [list, summary] = await Promise.all([
      client.from("product_reviews").select(REVIEW_SELECT).eq("product_id", productId).eq("status", "approved").order("created_at", { ascending: false }).limit(30),
      client.rpc("product_rating_summary", { p_product_id: productId }),
    ]);
    if (list.error) throw list.error;
    if (summary.error) throw summary.error;
    return { reviews: (list.data ?? []).map(toReview), summary: toSummary(summary.data) };
  } catch (error) {
    console.error("[reviews] unavailable", error);
    return { reviews: [], summary: { count: 0, average: null } };
  }
}

export interface HomeReview extends Review {
  product: { name: string; slug: string };
}

/** Latest approved reviews of active products, for the home page. */
export async function getLatestReviews(limit = 6): Promise<HomeReview[]> {
  try {
    const { data, error } = await createPublicClient()
      .from("product_reviews")
      .select(`${REVIEW_SELECT}, products!inner(name, slug, is_active)`)
      .eq("status", "approved")
      .eq("products.is_active", true)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []).map((row) => {
      const p = (Array.isArray(row.products) ? row.products[0] : row.products) as { name: string; slug: string };
      return { ...toReview(row), product: { name: p.name, slug: p.slug } };
    });
  } catch (error) {
    console.error("[reviews] latest unavailable", error);
    return [];
  }
}

export interface MyReviewState {
  signedIn: boolean;
  eligible: boolean;
  mine: (Review & { status: ReviewStatus }) | null;
}

/** For the signed-in shopper: may they review, and their existing review. */
export async function getMyReviewState(productId: string): Promise<MyReviewState> {
  const user = await getSessionUser();
  if (!user) return { signedIn: false, eligible: false, mine: null };
  const supabase = await createClient();
  const [eligible, mine] = await Promise.all([
    supabase.rpc("can_review_product", { p_product_id: productId }),
    supabase.from("product_reviews").select(`${REVIEW_SELECT}, status`).eq("product_id", productId).eq("user_id", user.id).maybeSingle(),
  ]);
  return {
    signedIn: true,
    eligible: eligible.data === true,
    mine: mine.data ? { ...toReview(mine.data), status: mine.data.status as ReviewStatus } : null,
  };
}
