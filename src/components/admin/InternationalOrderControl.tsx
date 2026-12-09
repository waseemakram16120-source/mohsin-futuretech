"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { setPaymentLink, setShippingFee, type AdminResult } from "@/app/admin/actions";
import { FormMessage, inputClasses } from "@/components/forms/Field";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

/**
 * International order: the admin sets the shipping fee (the total updates)
 * and pastes the payment link the customer sees on their order page.
 */
export function InternationalOrderControl({
  orderId,
  deliveryCharge,
  shippingPending,
  paymentLink,
  feeEditable,
  linkEditable,
}: {
  orderId: string;
  deliveryCharge: number;
  shippingPending: boolean;
  paymentLink: string | null;
  /** Order still pending and not yet paid (or the payment was rejected). */
  feeEditable: boolean;
  /** Payment not approved and order not closed. */
  linkEditable: boolean;
}) {
  const router = useRouter();
  const id = useId();
  const [fee, setFee] = useState(shippingPending ? "" : String(deliveryCharge));
  const [link, setLink] = useState(paymentLink ?? "");
  const [feeResult, setFeeResult] = useState<AdminResult | null>(null);
  const [linkResult, setLinkResult] = useState<AdminResult | null>(null);
  const [pending, start] = useTransition();

  const saveFee = () =>
    start(async () => {
      const r = await setShippingFee({ orderId, fee: fee.trim() === "" ? -1 : Number(fee) });
      setFeeResult(r);
      if (r.ok) router.refresh();
    });

  const saveLink = (value: string) =>
    start(async () => {
      const r = await setPaymentLink({ orderId, link: value });
      setLinkResult(r);
      if (r.ok) router.refresh();
    });

  return (
    <div className="space-y-6" data-testid="intl-control">
      <div className="space-y-2">
        {feeResult ? (
          <FormMessage tone={feeResult.ok ? "success" : "error"} testId="fee-message">
            {feeResult.message}
          </FormMessage>
        ) : null}
        <label htmlFor={`${id}-fee`} className="text-sm font-medium">
          Shipping fee (Rs)
        </label>
        {feeEditable ? (
          <div className="flex flex-wrap gap-2">
            <input
              id={`${id}-fee`}
              inputMode="decimal"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              placeholder="e.g. 6500"
              className={cn(inputClasses(false), "max-w-48")}
              data-testid="fee-input"
            />
            <Button disabled={pending} onClick={saveFee} className="h-12">
              {shippingPending ? "Set shipping fee" : "Update fee"}
            </Button>
          </div>
        ) : (
          <p id={`${id}-fee`} className="text-sm text-ink-soft">
            Locked at the current fee because the customer has submitted a payment or the order has moved on.
          </p>
        )}
      </div>

      <div className="space-y-2">
        {linkResult ? (
          <FormMessage tone={linkResult.ok ? "success" : "error"} testId="link-message">
            {linkResult.message}
          </FormMessage>
        ) : null}
        <label htmlFor={`${id}-link`} className="text-sm font-medium">
          Payment link <span className="font-normal text-muted">(shown on the customer&rsquo;s order page)</span>
        </label>
        {linkEditable ? (
          <div className="flex flex-wrap gap-2">
            <input
              id={`${id}-link`}
              type="url"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              maxLength={500}
              placeholder="https://"
              className={cn(inputClasses(false), "min-w-0 flex-1")}
              data-testid="link-input"
            />
            <Button disabled={pending || link.trim() === ""} onClick={() => saveLink(link)} className="h-12">
              Save link
            </Button>
            {paymentLink ? (
              <Button
                variant="ghost"
                disabled={pending}
                className="h-12"
                onClick={() => {
                  setLink("");
                  saveLink("");
                }}
              >
                Remove
              </Button>
            ) : null}
          </div>
        ) : (
          <p id={`${id}-link`} className="break-all text-sm text-ink-soft">
            {paymentLink ?? "No link."}
          </p>
        )}
      </div>
    </div>
  );
}
