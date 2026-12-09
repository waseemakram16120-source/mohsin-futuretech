"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setContactStatus, type AdminResult } from "@/app/admin/actions";
import { FormMessage } from "@/components/forms/Field";
import { Button } from "@/components/ui/Button";
import type { ContactMessageRow } from "@/lib/admin/contact";
import type { ContactStatus } from "@/lib/contact/schema";
import { cn } from "@/lib/cn";

const dateFmt = new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" });

/** Contact form messages: read, reply (email / WhatsApp / phone), archive. */
export function ContactInbox({ messages, archived }: { messages: ContactMessageRow[]; archived: boolean }) {
  const router = useRouter();
  const [result, setResult] = useState<AdminResult | null>(null);
  const [pending, start] = useTransition();

  const act = (id: string, status: ContactStatus) =>
    start(async () => {
      const r = await setContactStatus({ id, status });
      setResult(r);
      if (r.ok) router.refresh();
    });

  if (messages.length === 0) {
    return (
      <p className="rounded-card border border-dashed border-stone p-8 text-center text-sm text-ink-soft" data-testid="contact-empty">
        {archived ? "No archived messages." : "No messages from the contact form yet."}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {result ? <FormMessage tone={result.ok ? "success" : "error"}>{result.message}</FormMessage> : null}
      <ul className="space-y-3" aria-label="Contact form messages">
        {messages.map((m) => {
          const subject = m.subject ? `Re: ${m.subject}` : "Your message to our store";
          const waNumber = m.phone ? m.phone.replace(/^\+/, "").replace(/^0(3\d{9})$/, "92$1") : null;
          return (
            <li
              key={m.id}
              data-testid="contact-row"
              className={cn("rounded-card border bg-surface p-4 sm:p-5", m.status === "new" ? "border-ink" : "border-stone")}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold">
                  {m.name}
                  {m.status === "new" ? (
                    <span className="ml-2 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning">New</span>
                  ) : null}
                </p>
                <time dateTime={m.createdAt} className="text-xs text-muted">
                  {dateFmt.format(new Date(m.createdAt))}
                </time>
              </div>
              <p className="mt-1 text-sm text-ink-soft">
                <a href={`mailto:${m.email}?subject=${encodeURIComponent(subject)}`} className="underline underline-offset-4">
                  {m.email}
                </a>
                {m.phone ? <> · {m.phone}</> : null}
                {m.orderNumber ? <> · Order <span className="font-mono">{m.orderNumber}</span></> : null}
              </p>
              {m.subject ? <p className="mt-3 text-sm font-medium">{m.subject}</p> : null}
              <p className="mt-2 text-sm whitespace-pre-wrap">{m.body}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a
                  href={`mailto:${m.email}?subject=${encodeURIComponent(subject)}`}
                  className="inline-flex h-9 items-center rounded-xs border border-stone-strong px-3 text-sm font-medium hover:bg-sand"
                >
                  Reply by email
                </a>
                {waNumber && /^\d{10,15}$/.test(waNumber) ? (
                  <a
                    href={`https://wa.me/${waNumber}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center rounded-xs border border-stone-strong px-3 text-sm font-medium hover:bg-sand"
                  >
                    WhatsApp
                  </a>
                ) : null}
                {m.status === "new" ? (
                  <Button size="sm" variant="secondary" disabled={pending} onClick={() => act(m.id, "read")}>
                    Mark as read
                  </Button>
                ) : null}
                {m.status === "archived" ? (
                  <Button size="sm" variant="secondary" disabled={pending} onClick={() => act(m.id, "read")}>
                    Move to inbox
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" disabled={pending} onClick={() => act(m.id, "archived")}>
                    Archive
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
