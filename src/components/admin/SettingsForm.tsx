"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type ReactNode } from "react";
import { saveSettings, type CatalogResult } from "@/app/admin/catalog-actions";
import { FormMessage, inputClasses } from "@/components/forms/Field";
import { Button } from "@/components/ui/Button";
import type { RawSettings } from "@/lib/admin/catalog";
import { cn } from "@/lib/cn";
import { DEFAULT_ANNOUNCEMENT, DEFAULT_POLICY_TEXT, policyPage, type PolicyKey } from "@/config/policies";

type Key =
  | "storeName" | "supportPhone" | "supportEmail" | "whatsapp" | "storeAddress" | "deliveryCharge" | "freeDeliveryMin"
  | "lowStockThreshold" | "easypaisaName" | "easypaisaNumber" | "jazzcashName" | "jazzcashNumber" | "announcementText"
  | PolicyField;

type PolicyField = "policyShipping" | "policyReturn" | "policyRefund" | "policyPrivacy" | "policyTerms";
const POLICY_FIELDS: { field: PolicyField; key: PolicyKey }[] = [
  { field: "policyShipping", key: "shipping" },
  { field: "policyReturn", key: "return" },
  { field: "policyRefund", key: "refund" },
  { field: "policyPrivacy", key: "privacy" },
  { field: "policyTerms", key: "terms" },
];

export function SettingsForm({ settings }: { settings: RawSettings }) {
  const router = useRouter();
  const uid = useId();
  const [v, setV] = useState<Record<Key, string>>({
    storeName: settings.store_name,
    supportPhone: settings.support_phone ?? "",
    supportEmail: settings.support_email ?? "",
    whatsapp: settings.whatsapp_number ? `0${settings.whatsapp_number.slice(2)}` : "",
    storeAddress: settings.store_address ?? "",
    deliveryCharge: String(settings.delivery_charge),
    freeDeliveryMin: String(settings.free_delivery_min),
    lowStockThreshold: String(settings.low_stock_threshold),
    easypaisaName: settings.easypaisa_account_name ?? "",
    easypaisaNumber: settings.easypaisa_account_number ?? "",
    jazzcashName: settings.jazzcash_account_name ?? "",
    jazzcashNumber: settings.jazzcash_account_number ?? "",
    announcementText: settings.announcement_text ?? "",
    policyShipping: settings.policy_shipping ?? "",
    policyReturn: settings.policy_return ?? "",
    policyRefund: settings.policy_refund ?? "",
    policyPrivacy: settings.policy_privacy ?? "",
    policyTerms: settings.policy_terms ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<CatalogResult | null>(null);
  const [pending, start] = useTransition();

  const field = (k: Key, label: string, opts: { hint?: string; inputMode?: "decimal" | "numeric" | "tel" | "email" } = {}) => (
    <div>
      <label htmlFor={`${uid}-${k}`} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={`${uid}-${k}`}
        value={v[k]}
        inputMode={opts.inputMode}
        onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value }))}
        aria-invalid={Boolean(errors[k])}
        aria-describedby={errors[k] ? `${uid}-${k}-err` : opts.hint ? `${uid}-${k}-hint` : undefined}
        className={cn(inputClasses(Boolean(errors[k])), "mt-1.5")}
      />
      {errors[k] ? (
        <p id={`${uid}-${k}-err`} className="mt-1 text-sm text-sale">
          {errors[k]}
        </p>
      ) : opts.hint ? (
        <p id={`${uid}-${k}-hint`} className="mt-1 text-xs text-muted">
          {opts.hint}
        </p>
      ) : null}
    </div>
  );
  const policyBox = ({ field: k, key }: { field: PolicyField; key: PolicyKey }) => {
    const meta = policyPage(key);
    return (
      <div key={k} className="sm:col-span-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <label htmlFor={`${uid}-${k}`} className="text-sm font-medium">
            {meta.title}{" "}
            <a href={meta.path} target="_blank" rel="noopener noreferrer" className="text-xs font-normal text-muted underline underline-offset-4">
              view page
            </a>
          </label>
          <button
            type="button"
            className="text-xs font-medium text-ink underline underline-offset-4"
            onClick={() => setV((x) => ({ ...x, [k]: DEFAULT_POLICY_TEXT[key] }))}
          >
            {v[k] ? "Replace with default text" : "Start from default text"}
          </button>
        </div>
        <textarea
          id={`${uid}-${k}`}
          value={v[k]}
          rows={v[k] ? 12 : 3}
          placeholder="Empty: the page shows the default wording."
          onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value }))}
          aria-invalid={Boolean(errors[k])}
          aria-describedby={errors[k] ? `${uid}-${k}-err` : undefined}
          className={cn(inputClasses(Boolean(errors[k])), "mt-1.5 h-auto py-2 font-mono text-xs leading-relaxed")}
        />
        {errors[k] ? (
          <p id={`${uid}-${k}-err`} className="mt-1 text-sm text-sale">
            {errors[k]}
          </p>
        ) : null}
      </div>
    );
  };
  const box = (title: string, children: ReactNode, intro?: string) => (
    <section className="rounded-card border border-stone bg-surface p-5 sm:p-6" aria-label={title}>
      <h2 className="font-display text-xl">{title}</h2>
      {intro ? <p className="mt-1 text-sm text-ink-soft">{intro}</p> : null}
      <div className="mt-4 grid gap-5 sm:grid-cols-2">{children}</div>
    </section>
  );

  return (
    <form
      noValidate
      aria-label="Store settings"
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveSettings(v);
          setErrors(r.errors ?? {});
          setResult(r);
          if (r.ok) router.refresh();
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
      }}
    >
      {result ? <FormMessage tone={result.ok ? "success" : "error"} testId="settings-message">{result.message}</FormMessage> : null}
      {box(
        "Store & contact",
        <>
          {field("storeName", "Store name")}
          {field("whatsapp", "WhatsApp number", { hint: "Used for the chat button, e.g. 0300 1234567.", inputMode: "tel" })}
          {field("supportPhone", "Phone shown in the footer", { inputMode: "tel" })}
          {field("supportEmail", "Support email", { inputMode: "email" })}
          <div className="sm:col-span-2">{field("storeAddress", "Shop address")}</div>
        </>,
      )}
      {box(
        "Delivery & stock",
        <>
          {field("deliveryCharge", "Delivery charge (Rs)", { inputMode: "decimal" })}
          {field("freeDeliveryMin", "Free delivery from (Rs)", { hint: "Order total after discount. 0 = always free.", inputMode: "decimal" })}
          {field("lowStockThreshold", "Low-stock warning at", { hint: "Variants with this many or fewer show as low stock.", inputMode: "numeric" })}
        </>,
      )}
      {box(
        "EasyPaisa & JazzCash accounts",
        <>
          {field("easypaisaName", "EasyPaisa account name")}
          {field("easypaisaNumber", "EasyPaisa account number", { inputMode: "tel" })}
          {field("jazzcashName", "JazzCash account name")}
          {field("jazzcashNumber", "JazzCash account number", { inputMode: "tel" })}
        </>,
        "Customers send money to these accounts and upload their receipt. A wallet is offered at checkout only when both its name and number are filled in. Double-check the numbers — customers pay exactly what is shown here.",
      )}
      {box(
        "Announcement line",
        <div className="sm:col-span-2">
          {field("announcementText", "Text at the top of every page", {
            hint: `Up to 160 characters. Empty: "${DEFAULT_ANNOUNCEMENT}". You can use {{shipping_time_pakistan}}, {{shipping_time_worldwide}} and {{free_delivery_min}}.`,
          })}
        </div>,
      )}
      {box(
        "Policy pages",
        <>{POLICY_FIELDS.map(policyBox)}</>,
        "Write \"## \" before a heading and \"- \" before a bullet point; leave an empty line between paragraphs. Text in [[double brackets]] shows highlighted as \"to be confirmed\" — replace it with the real answer. Empty box: the page shows the default wording.",
      )}
      <div className="sticky bottom-0 z-10 -mx-4 border-t border-stone bg-surface/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-card sm:border">
        <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto">
          {pending ? "Saving…" : "Save settings"}
        </Button>
      </div>
    </form>
  );
}
