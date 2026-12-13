import Link from "next/link";
import type { HomeReview } from "@/lib/reviews/queries";
import { Stars } from "./Stars";

/** Home page "Customer reviews": approved, real reviews only; hidden if none. */
export function HomeReviews({ reviews }: { reviews: HomeReview[] }) {
  if (reviews.length === 0) return null;
  return (
    <section aria-labelledby="home-reviews-title" className="container-page mt-20 sm:mt-24" data-testid="home-reviews">
      <p className="eyebrow text-accent">Verified purchases</p>
      <h2 id="home-reviews-title" className="mt-2 font-display text-[1.75rem] leading-tight font-medium tracking-tight sm:text-4xl">
        Customer reviews
      </h2>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {reviews.map((r) => (
          <li key={r.id} className="flex flex-col rounded-card border border-stone bg-surface p-5">
            <Stars rating={r.rating} className="text-base" />
            {r.title ? <p className="mt-3 text-sm font-semibold">{r.title}</p> : null}
            <p className="mt-2 line-clamp-5 text-sm leading-relaxed text-ink-soft">{r.body}</p>
            <p className="mt-auto pt-4 text-xs text-muted">
              {r.authorName} on{" "}
              <Link href={`/products/${r.product.slug}#reviews`} className="font-medium text-ink underline underline-offset-4">
                {r.product.name}
              </Link>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
