"use client";

import { useId, useState, type FormEvent } from "react";
import { Field, FormMessage, TextInput, inputClasses } from "@/components/forms/Field";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { CONTACT_MESSAGE_MAX, contactSchema } from "@/lib/contact/schema";
import { issuesByField } from "@/lib/auth/schemas";

const EMPTY = { name: "", email: "", phone: "", orderNumber: "", subject: "", message: "", website: "" };
type Values = typeof EMPTY;

/** Contact us form: sends to /api/contact, which lands in Admin → Messages. */
export function ContactForm() {
  const id = useId();
  const [v, setV] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  const set = (k: keyof Values) => (ev: { target: { value: string } }) => setV((x) => ({ ...x, [k]: ev.target.value }));

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setStatus(null);
    const parsed = contactSchema.safeParse(v);
    if (!parsed.success) {
      setErrors(issuesByField(parsed.error));
      return;
    }
    setErrors({});
    setPending(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(v),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; fieldErrors?: Record<string, string> };
      if (res.ok) {
        setV(EMPTY);
        setStatus({ tone: "success", text: "Thank you — your message has been sent. We'll reply by email or phone as soon as we can." });
      } else {
        setErrors(data.fieldErrors ?? {});
        setStatus({ tone: "error", text: data.error ?? "We couldn't send your message. Please try again." });
      }
    } catch {
      setStatus({ tone: "error", text: "No connection. Please check your internet and try again." });
    } finally {
      setPending(false);
    }
  }

  const e = errors;
  return (
    <form noValidate onSubmit={onSubmit} aria-label="Contact form" className="space-y-5">
      {status ? (
        <FormMessage tone={status.tone} testId="contact-message">
          {status.text}
        </FormMessage>
      ) : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id={`${id}-name`} label="Your name" error={e.name}>
          <TextInput id={`${id}-name`} autoComplete="name" value={v.name} onChange={set("name")} error={e.name} maxLength={80} />
        </Field>
        <Field id={`${id}-email`} label="Email" error={e.email}>
          <TextInput id={`${id}-email`} type="email" inputMode="email" autoComplete="email" value={v.email} onChange={set("email")} error={e.email} />
        </Field>
        <Field id={`${id}-phone`} label="Phone or WhatsApp" optional error={e.phone}>
          <TextInput id={`${id}-phone`} type="tel" inputMode="tel" autoComplete="tel" value={v.phone} onChange={set("phone")} error={e.phone} />
        </Field>
        <Field id={`${id}-order`} label="Order number" optional error={e.orderNumber}>
          <TextInput
            id={`${id}-order`}
            autoComplete="off"
            spellCheck={false}
            value={v.orderNumber}
            onChange={set("orderNumber")}
            error={e.orderNumber}
            className="font-mono uppercase"
          />
        </Field>
        <Field id={`${id}-subject`} label="Subject" optional error={e.subject} className="sm:col-span-2">
          <TextInput id={`${id}-subject`} value={v.subject} onChange={set("subject")} error={e.subject} maxLength={120} />
        </Field>
        <Field id={`${id}-message`} label="Message" error={e.message} className="sm:col-span-2" hint={`${v.message.length}/${CONTACT_MESSAGE_MAX}`}>
          <textarea
            id={`${id}-message`}
            rows={6}
            value={v.message}
            onChange={set("message")}
            maxLength={CONTACT_MESSAGE_MAX}
            aria-invalid={Boolean(e.message)}
            aria-describedby={e.message ? `${id}-message-error` : `${id}-message-hint`}
            className={cn(inputClasses(Boolean(e.message)), "h-auto py-3")}
          />
        </Field>
      </div>
      {/* Honeypot: invisible to people and screen readers; bots fill it. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={`${id}-website`}>Website</label>
        <input id={`${id}-website`} tabIndex={-1} autoComplete="off" value={v.website} onChange={set("website")} />
      </div>
      <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Sending…" : "Send message"}
      </Button>
    </form>
  );
}
