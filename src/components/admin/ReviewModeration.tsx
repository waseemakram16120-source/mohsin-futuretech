"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { moderateReview, type AdminResult } from "@/app/admin/actions";
import { FormMessage } from "@/components/forms/Field";
import { Stars } from "@/components/reviews/Stars";
import { Button } from "@/components/ui/Button";
import type { AdminReviewRow } from "@/lib/admin/reviews";
import type { ReviewStatus } from "@/lib/reviews/schema";

const dateFmt = new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" });

export function ReviewModeration({ reviews, status }: { reviews: AdminReviewRow[]; status: ReviewStatus }) {
  const router = useRouter();
  const [result, setResult] = useState<AdminResult | null>(null);
  const [pending, start] = useTransition();
  const act = (id: string, to: ReviewStatus) =>
    start(async () => {
      const r = await moderateReview({ id, status: to });
      setResult(r);
      if (r.ok) router.refresh();
    });

  return (
    <div className="space-y-4">
      {result ? <FormMessage tone={result.ok ? "success" : "error"}>{result.message}</FormMessage> : null}
      {reviews.length === 0 ? (
        <p className="rounded-card border border-dashed border-stone p-8 text-center text-sm text-ink-soft" data-testid="reviews-empty">
          {status === "pending" ? "No reviews waiting for approval." : status === "approved" ? "No approved reviews yet." : "No hidden reviews."}
        </p>
      ) : (
        <ul className="space-y-3" aria-label="Reviews">
          {reviews.map((r) => (
            <li key={r.id} className="rounded-card border border-stone bg-surface p-4 sm:p-5" data-testid="admin-review">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Stars rating={r.rating} className="text-base" />
                <time dateTime={r.createdAt} className="text-xs text-muted">
                  {dateFmt.format(new Date(r.createdAt))}
                </time>
              </div>
              {r.title ? <p className="mt-2 text-sm font-semibold">{r.title}</p> : null}
              <p className="mt-1 text-sm whitespace-pre-line">{r.body}</p>
              <p className="mt-3 text-xs text-ink-soft">
                {r.authorName}
                {r.customerEmail ? <> ({r.customerEmail})</> : null}
                {r.product ? (
                  <>
                    {" "}on{" "}
                    <Link href={`/products/${r.product.slug}`} className="underline underline-offset-4">
                      {r.product.name}
                    </Link>
                  </>
                ) : null}
                {r.orderNumber ? (
                  <>
                    {" "}· order{" "}
                    <Link href={`/admin/orders/${r.orderNumber}`} className="font-mono underline underline-offset-4">
                      {r.orderNumber}
                    </Link>
                  </>
                ) : null}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {r.status !== "approved" ? (
                  <Button size="sm" disabled={pending} onClick={() => act(r.id, "approved")}>
                    Approve
                  </Button>
                ) : null}
                {r.status !== "hidden" ? (
                  <Button size="sm" variant="secondary" disabled={pending} onClick={() => act(r.id, "hidden")}>
                    Hide
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
