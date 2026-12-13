/** Product review validation (pure, unit-tested). The database re-checks. */
import { z } from "@/lib/z";

export const REVIEW_BODY_MIN = 10;
export const REVIEW_BODY_MAX = 1000;
export const REVIEW_STATUSES = ["pending", "approved", "hidden"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const reviewInputSchema = z.object({
  productId: z.string().uuid(),
  rating: z.coerce.number({ error: "Choose a star rating." }).int().min(1, "Choose a star rating.").max(5, "Choose a star rating."),
  title: z
    .string()
    .optional()
    .default("")
    .transform((s) => s.replace(/\s+/g, " ").trim())
    .pipe(z.string().max(80, "Keep the title under 80 characters."))
    .transform((s) => s || null),
  body: z
    .string({ error: "Write your review." })
    .transform((s) => s.replace(/\r\n?/g, "\n").trim())
    .pipe(
      z
        .string()
        .min(REVIEW_BODY_MIN, `Write at least ${REVIEW_BODY_MIN} characters.`)
        .max(REVIEW_BODY_MAX, `Keep it under ${REVIEW_BODY_MAX} characters.`),
    ),
});

export const reviewRowSchema = z.object({
  id: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  title: z.string().nullable(),
  body: z.string(),
  author_name: z.string(),
  created_at: z.string(),
});

export interface Review {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  authorName: string;
  createdAt: string;
}

export function toReview(raw: unknown): Review {
  const r = reviewRowSchema.parse(raw);
  return { id: r.id, rating: r.rating, title: r.title, body: r.body, authorName: r.author_name, createdAt: r.created_at };
}

export interface RatingSummary {
  count: number;
  average: number | null;
}

export function toSummary(raw: unknown): RatingSummary {
  const row = z
    .array(z.object({ review_count: z.number(), average_rating: z.union([z.number(), z.string()]).nullable() }))
    .parse(raw)[0];
  if (!row || row.review_count === 0) return { count: 0, average: null };
  return { count: row.review_count, average: row.average_rating === null ? null : Number(row.average_rating) };
}

export const REVIEW_ERRORS: Record<string, string> = {
  sign_in_required: "Please sign in to write a review.",
  not_eligible: "Only customers who received this product can review it.",
  invalid_rating: "Choose a star rating.",
  invalid_review: `Write between ${REVIEW_BODY_MIN} and ${REVIEW_BODY_MAX} characters.`,
};
