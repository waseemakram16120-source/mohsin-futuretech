import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import type { FeatureCard } from "@/lib/home/features";
import { OpenChatButton } from "./OpenChatButton";

const actionClass =
  "mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-ink underline underline-offset-4 hover:text-accent";

/**
 * Four feature cards under the hero. Each card slides up into place as it
 * scrolls into view (pure CSS, `.reveal-on-scroll` in globals.css): no
 * JavaScript, nothing hidden if the browser can't animate, and no motion at
 * all for visitors who ask for reduced motion.
 */
export function FeaturesStrip({ cards }: { cards: FeatureCard[] }) {
  if (cards.length === 0) return null;
  return (
    <section aria-labelledby="features-title" className="border-b border-stone bg-paper" data-testid="features-strip">
      <div className="container-page py-8 sm:py-10">
        <h2 id="features-title" className="sr-only">
          Why shop with us
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((card, i) => (
            <li
              key={card.key}
              data-testid="feature-card"
              className="reveal-on-scroll flex flex-col rounded-card border border-stone bg-surface p-5"
              style={{ "--reveal-index": i } as React.CSSProperties}
            >
              <span className="inline-flex size-11 items-center justify-center rounded-full bg-accent-soft text-accent">
                <Icon name={card.icon} className="size-5" />
              </span>
              <h3 className="mt-4 text-base font-semibold">{card.title}</h3>
              <p className="mt-1 flex-1 text-sm leading-relaxed text-muted">{card.text}</p>
              {card.action?.kind === "link" && (
                <Link href={card.action.href} className={actionClass}>
                  {card.action.label}
                </Link>
              )}
              {card.action?.kind === "chat" && <OpenChatButton label={card.action.label} className={`${actionClass} self-start`} />}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
