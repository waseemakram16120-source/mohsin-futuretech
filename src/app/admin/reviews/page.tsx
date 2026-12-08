import type { Metadata } from "next";
import Link from "next/link";
import { ReviewModeration } from "@/components/admin/ReviewModeration";
import { AdminPageHeader } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/auth";
import { getAdminReviews } from "@/lib/admin/reviews";
import { cn } from "@/lib/cn";
import { REVIEW_STATUSES, type ReviewStatus } from "@/lib/reviews/schema";

export const metadata: Metadata = { title: "Reviews" };

const LABEL: Record<ReviewStatus, string> = { pending: "Waiting", approved: "Approved", hidden: "Hidden" };

type Props = { searchParams: Promise<{ status?: string }> };

export default async function AdminReviewsPage({ searchParams }: Props) {
  await requireAdmin("/admin/reviews");
  const { status: raw } = await searchParams;
  const status: ReviewStatus = (REVIEW_STATUSES as readonly string[]).includes(raw ?? "") ? (raw as ReviewStatus) : "pending";
  const reviews = await getAdminReviews(status);
  return (
    <div>
      <AdminPageHeader
        title="Reviews"
        description="Reviews from customers whose order was delivered. Nothing appears on the site until you approve it; you can hide a review at any time."
      />
      <nav aria-label="Review status" className="mb-6 flex gap-1 border-b border-stone">
        {REVIEW_STATUSES.map((s) => (
          <Link
            key={s}
            href={s === "pending" ? "/admin/reviews" : `/admin/reviews?status=${s}`}
            aria-current={status === s ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-4 py-2.5 text-sm font-medium",
              status === s ? "border-ink text-ink" : "border-transparent text-ink-soft hover:text-ink",
            )}
          >
            {LABEL[s]}
          </Link>
        ))}
      </nav>
      <ReviewModeration reviews={reviews} status={status} />
    </div>
  );
}
