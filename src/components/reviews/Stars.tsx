import { cn } from "@/lib/cn";

const STAR = "M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z";

/** Read-only star rating; the text alternative is on the wrapper. */
export function Stars({ rating, className, label }: { rating: number; className?: string; label?: string }) {
  const rounded = Math.round(rating * 2) / 2;
  return (
    <span role="img" aria-label={label ?? `${rating} out of 5 stars`} className={cn("inline-flex gap-0.5 text-accent", className)}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = rounded >= i ? 1 : rounded >= i - 0.5 ? 0.5 : 0;
        return (
          <svg key={i} viewBox="0 0 24 24" className="size-[1em]" aria-hidden="true">
            <defs>
              <linearGradient id={`star-${i}-${fill}`}>
                <stop offset={`${fill * 100}%`} stopColor="currentColor" />
                <stop offset={`${fill * 100}%`} stopColor="transparent" />
              </linearGradient>
            </defs>
            <path d={STAR} fill={`url(#star-${i}-${fill})`} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
        );
      })}
    </span>
  );
}
