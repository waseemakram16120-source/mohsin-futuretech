import "server-only";

import type { ReviewStatus } from "@/lib/reviews/schema";
import { createClient } from "@/lib/supabase/server";

export interface AdminReviewRow {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  authorName: string;
  status: ReviewStatus;
  createdAt: string;
  product: { name: string; slug: string } | null;
  customerEmail: string | null;
  orderNumber: string | null;
}

/** Reviews for moderation (RLS: admins read all). */
export async function getAdminReviews(status: ReviewStatus): Promise<AdminReviewRow[]> {
  const { data, error } = await (await createClient())
    .from("product_reviews")
    .select("id, rating, title, body, author_name, status, created_at, products(name, slug), profiles!product_reviews_user_id_fkey(email), orders(order_number)")
    .eq("status", status)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error("Could not load reviews", { cause: error });
  const one = <T,>(v: unknown): T | null => ((Array.isArray(v) ? (v[0] ?? null) : v) as T | null);
  return (data ?? []).map((r) => ({
    id: r.id,
    rating: r.rating,
    title: r.title,
    body: r.body,
    authorName: r.author_name,
    status: r.status,
    createdAt: r.created_at,
    product: one<{ name: string; slug: string }>(r.products),
    customerEmail: one<{ email: string }>(r.profiles)?.email ?? null,
    orderNumber: one<{ order_number: string }>(r.orders)?.order_number ?? null,
  }));
}
