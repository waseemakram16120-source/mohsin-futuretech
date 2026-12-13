"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { submitReview, type ReviewResult } from "@/app/(shop)/products/[slug]/actions";
import { Field, FormMessage, TextInput, inputClasses } from "@/components/forms/Field";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { REVIEW_BODY_MAX } from "@/lib/reviews/schema";

const LABELS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

export function ReviewForm({
  productId,
  initial,
}: {
  productId: string;
  initial: { rating: number; title: string | null; body: string } | null;
}) {
  const router = useRouter();
  const id = useId();
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [result, setResult] = useState<ReviewResult | null>(null);
  const [pending, start] = useTransition();
  const e = result?.errors ?? {};

  return (
    <form
      noValidate
      aria-label="Write a review"
      className="space-y-5"
      onSubmit={(ev) => {
        ev.preventDefault();
        start(async () => {
          const r = await submitReview({ productId, rating, title, body });
          setResult(r);
          if (r.ok) router.refresh();
        });
      }}
    >
      {result ? (
        <FormMessage tone={result.ok ? "success" : "error"} testId="review-message">
          {result.message}
        </FormMessage>
      ) : null}
      <fieldset>
        <legend className="text-sm font-medium">Your rating</legend>
        <div className="mt-2 flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer">
              <input
                type="radio"
                name={`${id}-rating`}
                value={n}
                checked={rating === n}
                onChange={() => setRating(n)}
                className="peer sr-only"
                aria-label={`${n} star${n > 1 ? "s" : ""} — ${LABELS[n]}`}
              />
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className={cn(
                  "size-9 rounded-xs p-1 peer-focus-visible:outline-2 peer-focus-visible:outline-ink",
                  n <= rating ? "fill-current text-accent" : "fill-transparent text-stone-strong",
                )}
              >
                <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
              </svg>
            </label>
          ))}
          <span className="ml-2 text-sm text-ink-soft" aria-live="polite">
            {rating ? LABELS[rating] : ""}
          </span>
        </div>
        {e.rating ? (
          <p id={`${id}-rating-error`} className="mt-1 text-sm text-sale">
            {e.rating}
          </p>
        ) : null}
      </fieldset>
      <Field id={`${id}-title`} label="Title" optional error={e.title}>
        <TextInput id={`${id}-title`} value={title} onChange={(ev) => setTitle(ev.target.value)} maxLength={80} error={e.title} />
      </Field>
      <Field id={`${id}-body`} label="Your review" error={e.body} hint={`${body.length}/${REVIEW_BODY_MAX}`}>
        <textarea
          id={`${id}-body`}
          rows={5}
          value={body}
          maxLength={REVIEW_BODY_MAX}
          onChange={(ev) => setBody(ev.target.value)}
          aria-invalid={Boolean(e.body)}
          aria-describedby={e.body ? `${id}-body-error` : `${id}-body-hint`}
          className={cn(inputClasses(Boolean(e.body)), "h-auto py-3")}
        />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Sending…" : initial ? "Update review" : "Submit review"}
      </Button>
    </form>
  );
}
