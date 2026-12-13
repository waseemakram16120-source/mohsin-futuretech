import Link from "next/link";
import { Suspense } from "react";
import { getMyReviewState, getProductReviews } from "@/lib/reviews/queries";
import type { Review } from "@/lib/reviews/schema";
import { ReviewForm } from "./ReviewForm";
import { Stars } from "./Stars";

const dateFmt = new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeZone: "Asia/Karachi" });

export function ReviewItem({ review, children }: { review: Review; children?: React.ReactNode }) {
  return (
    <article className="py-5" data-testid="review">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Stars rating={review.rating} className="text-base" />
        {review.title ? <h3 className="text-sm font-semibold">{review.title}</h3> : null}
      </div>
      <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-ink-soft">{review.body}</p>
      <p className="mt-2 text-xs text-muted">
        {review.authorName} · Verified purchase · <time dateTime={review.createdAt}>{dateFmt.format(new Date(review.createdAt))}</time>
      </p>
      {children}
    </article>
  );
}

const STATUS_TEXT = {
  pending: "Your review is waiting for approval.",
  approved: "Your review is published.",
  hidden: "Your review is not shown on the site.",
} as const;

async function MyReview({ productId, slug }: { productId: string; slug: string }) {
  const state = await getMyReviewState(productId);
  if (!state.signedIn) {
    return (
      <p className="text-sm text-ink-soft">
        Bought this?{" "}
        <Link href={`/login?next=${encodeURIComponent(`/products/${slug}#reviews`)}`} className="font-medium text-ink underline underline-offset-4">
          Sign in
        </Link>{" "}
        to review it after your order is delivered.
      </p>
    );
  }
  if (!state.eligible && !state.mine) {
    return <p className="text-sm text-ink-soft">You can review this product once an order containing it has been delivered to you.</p>;
  }
  return (
    <div className="space-y-4">
      {state.mine ? (
        <p className="text-sm text-ink-soft" data-testid="my-review-status">
          {STATUS_TEXT[state.mine.status]} {state.eligible ? "You can edit it below (it will be checked again)." : null}
        </p>
      ) : null}
      {state.eligible ? (
        <ReviewForm productId={productId} initial={state.mine ? { rating: state.mine.rating, title: state.mine.title, body: state.mine.body } : null} />
      ) : null}
    </div>
  );
}

/** Product page reviews: average, approved reviews, and the write form. */
export async function ProductReviews({ productId, slug }: { productId: string; slug: string }) {
  const { reviews, summary } = await getProductReviews(productId);
  return (
    <section id="reviews" aria-labelledby="reviews-title" className="container-page mt-20 scroll-mt-24">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-16">
        <div>
          <h2 id="reviews-title" className="font-display text-[1.75rem] leading-tight font-medium tracking-tight sm:text-4xl">
            Customer reviews
          </h2>
          {summary.count > 0 && summary.average !== null ? (
            <div className="mt-4 flex items-center gap-3" data-testid="rating-summary">
              <span className="font-display text-4xl">{summary.average.toFixed(1)}</span>
              <div>
                <Stars rating={summary.average} className="text-lg" label={`Average ${summary.average.toFixed(1)} out of 5 stars`} />
                <p className="text-sm text-ink-soft">
                  {summary.count} review{summary.count === 1 ? "" : "s"}
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-ink-soft" data-testid="no-reviews">
              No reviews yet.
            </p>
          )}
          <div className="mt-8 rounded-card border border-stone bg-surface p-5">
            <h3 className="font-display text-xl">Write a review</h3>
            <div className="mt-4">
              <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
                <MyReview productId={productId} slug={slug} />
              </Suspense>
            </div>
          </div>
        </div>
        {reviews.length > 0 ? (
          <div className="divide-y divide-stone border-y border-stone">
            {reviews.map((r) => (
              <ReviewItem key={r.id} review={r} />
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
