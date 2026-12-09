import Link from "next/link";
import { Fragment } from "react";
import { POLICY_PAGES, type PolicyKey } from "@/config/policies";
import { parsePolicy, type Segment } from "@/lib/policies";

function Segments({ segments }: { segments: Segment[] }) {
  return (
    <>
      {segments.map((s, i) =>
        s.placeholder ? (
          <mark
            key={i}
            data-testid="policy-placeholder"
            className="rounded-xs bg-warning-soft px-1 font-medium text-warning"
            title="Waiting for the store owner to confirm this"
          >
            {s.text}
          </mark>
        ) : s.href ? (
          s.href.startsWith("/") ? (
            <Link key={i} href={s.href} className="font-medium text-ink underline underline-offset-4">
              {s.text}
            </Link>
          ) : (
            <a key={i} href={s.href} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline underline-offset-4">
              {s.text}
            </a>
          )
        ) : (
          <Fragment key={i}>{s.text}</Fragment>
        ),
      )}
    </>
  );
}

/** Anchor for a heading: "Worldwide shipping" → "worldwide-shipping". */
export function headingId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Renders policy text (see src/config/policies.ts for the format). */
export function PolicyContent({ text }: { text: string }) {
  const blocks = parsePolicy(text);
  return (
    <div className="space-y-4 leading-relaxed text-ink-soft" data-testid="policy-content">
      {blocks.map((b, i) => {
        if (b.type === "heading") {
          return (
            <h2 key={i} id={headingId(b.text)} className="scroll-mt-24 pt-6 font-display text-2xl text-ink first:pt-0">
              {b.text}
            </h2>
          );
        }
        if (b.type === "list") {
          return (
            <ul key={i} className="list-disc space-y-2 pl-5">
              {b.items.map((item, j) => (
                <li key={j}>
                  <Segments segments={item} />
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i}>
            <Segments segments={b.segments} />
          </p>
        );
      })}
    </div>
  );
}

/** Links to the other policy pages, shown at the end of each one. */
export function OtherPolicies({ current }: { current: PolicyKey }) {
  return (
    <nav aria-label="Other policies" className="border-t border-stone pt-6">
      <h2 className="eyebrow text-muted">Other policies</h2>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {POLICY_PAGES.filter((p) => p.key !== current).map((p) => (
          <li key={p.key}>
            <Link href={p.path} className="font-medium text-ink underline underline-offset-4">
              {p.title}
            </Link>
          </li>
        ))}
        <li>
          <Link href="/contact" className="font-medium text-ink underline underline-offset-4">
            Contact us
          </Link>
        </li>
      </ul>
    </nav>
  );
}
