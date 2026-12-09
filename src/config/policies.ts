/**
 * Customer-facing policies — the default wording.
 *
 * WHERE TO EDIT
 *   1. Admin → Settings → "Policy pages": the store owner can replace any
 *      page's text there (no redeploy). An empty box means "use the default
 *      below".
 *   2. This file: the defaults used when Admin → Settings is empty.
 *
 * TEXT FORMAT (same in both places)
 *   "## Heading"        a section heading
 *   "- item"            a bullet point
 *   blank line          a new paragraph
 *   {{name}}            replaced with a value (see POLICY_VARIABLES below)
 *   [text](link)        a link; the link must start with https:// or /
 *   [[To be confirmed: …]]
 *                       a PLACEHOLDER for information the client has not given
 *                       yet. It is shown highlighted on the page so it is never
 *                       mistaken for a real promise. Replace it with the real
 *                       answer once the client confirms it.
 *
 * Confirmed by the client (December 2026):
 *   - Delivery: Pakistan 8–12 working days, worldwide 12–18 working days.
 *   - Returns: within 15 days of delivery; used items cannot be returned;
 *     items must be unused and in original condition; the customer pays
 *     return shipping. Damaged or wrong items: sent back unused, the store
 *     exchanges or refunds, and the customer pays half (50%) of the delivery
 *     fee.
 *   - Refunds: Pakistan by JazzCash or Easypaisa, other countries by bank
 *     transfer, within 3–5 working days of the store receiving the return.
 *     Cash on Delivery: the customer pays the return delivery fee and is
 *     refunded by JazzCash or Easypaisa.
 *   - Worldwide: ships to every country; rate differs by country and is
 *     confirmed before payment; international customers pay by bank transfer
 *     or a payment link (card payments later).
 * Still to be confirmed (see PENDING_CLIENT_INFO): per-country rates and who
 * pays customs duties.
 */

export const policies = {
  /** true = pages show "Draft wording" until the owner approves the text. */
  draft: true,
  businessHours: "Monday to Saturday, 11 am – 8 pm",
  shippingTimes: {
    pakistan: "8–12 working days",
    worldwide: "12–18 working days",
  },
} as const;

/** Information the client has not supplied yet. Shown in docs and tests. */
export const PENDING_CLIENT_INFO = [
  "Worldwide shipping: the shipping rate for each country",
  "Worldwide shipping: who pays customs duties and import taxes",
] as const;

export type PolicyKey = "privacy" | "terms" | "shipping" | "refund" | "return";

export interface PolicyPageMeta {
  key: PolicyKey;
  path: string;
  title: string;
  description: string;
  /** Column in store_settings that overrides the default text. */
  column: `policy_${PolicyKey}`;
}

export const POLICY_PAGES: readonly PolicyPageMeta[] = [
  { key: "shipping", path: "/shipping-policy", title: "Shipping policy", description: "Delivery times and charges for Pakistan and worldwide orders.", column: "policy_shipping" },
  { key: "return", path: "/return-policy", title: "Return policy", description: "How to return an item, and who pays the return shipping.", column: "policy_return" },
  { key: "refund", path: "/refund-policy", title: "Refund policy", description: "When and how refunds are made.", column: "policy_refund" },
  { key: "privacy", path: "/privacy", title: "Privacy policy", description: "What information we collect and how we use it.", column: "policy_privacy" },
  { key: "terms", path: "/terms", title: "Terms & conditions", description: "The terms that apply when you shop with us.", column: "policy_terms" },
] as const;

export function policyPage(key: PolicyKey): PolicyPageMeta {
  return POLICY_PAGES.find((p) => p.key === key)!;
}

/**
 * Variables available as {{name}} in policy text. Values come from
 * Admin → Settings (store_settings) with src/config/store.ts as fallback.
 */
export const POLICY_VARIABLES = [
  "store_name",
  "email",
  "phone",
  "address",
  "shipping_time_pakistan",
  "shipping_time_worldwide",
  "delivery_charge",
  "free_delivery_min",
  "business_hours",
  "whatsapp_url",
] as const;
export type PolicyVariable = (typeof POLICY_VARIABLES)[number];

/** Default text for each page, in the format described at the top. */
export const DEFAULT_POLICY_TEXT: Record<PolicyKey, string> = {
  shipping: `## Delivery times

- Pakistan: {{shipping_time_pakistan}} after your order is confirmed.
- Worldwide: {{shipping_time_worldwide}} after your order is confirmed.

Working days are Monday to Saturday, excluding public holidays. Delivery times are estimates from our courier partners; remote areas and customs checks can add time.

## Delivery charges — Pakistan

Orders under {{free_delivery_min}}: {{delivery_charge}}. Orders of {{free_delivery_min}} or more: free. The free-delivery amount is counted after any coupon discount.

## Worldwide shipping

We ship worldwide. Shipping rates vary by country and are confirmed before payment. International customers pay by a secure payment link that we send after confirming the shipping fee (card payments coming soon).

- Customs duties and import taxes: [[To be confirmed: who pays customs duties]]

Questions about an international order? [Contact us on WhatsApp]({{whatsapp_url}}).

## Before dispatch

- Cash on Delivery orders may receive a confirmation call or WhatsApp message before dispatch.
- EasyPaisa / JazzCash orders are dispatched after we verify your payment.

## Tracking

You can follow your order at any time on the Track your order page or in My orders.`,

  return: `## Return window

You can request a return within 15 days of delivery.

## Condition of returned items

- Items must be unused and in their original condition.
- Used items cannot be returned.

## Return shipping

For a normal return, the customer pays the shipping cost of sending the item back to us.

## Damaged or wrong items

If your item arrives damaged, or is not what you ordered, send it back to us without using it. We will either exchange it and send you the right item, or refund you. In this case, you pay half (50%) of the delivery fee.

## How to start a return

Message us on WhatsApp or through the Contact us page with your order number and a photo of the item. We will reply with the return address.

## Refunds

See our Refund policy.`,

  refund: `## When a refund is made

A refund is made after we receive the returned item and check its condition, or when we cancel an order that you have already paid for.

## How you are refunded

- Orders in Pakistan: to your JazzCash or Easypaisa account.
- Orders from other countries: by bank transfer.

## How long it takes

Within 3–5 working days of the return parcel reaching us.

## What is refunded

The price of the returned items. Return shipping is paid by the customer and is not refunded; see our Return policy.

## Cash on Delivery orders

The customer pays the delivery fee for sending the item back. Your refund is made to your JazzCash or Easypaisa account.`,

  privacy: `## What we collect

Your name, mobile number, email (optional), delivery address and order details; for EasyPaisa / JazzCash orders, the Transaction ID and receipt image you upload. If you create an account, your saved addresses and wishlist. If you write to us through the Contact us form, your message and contact details.

## How we use it

Only to process and deliver your orders, verify payments, contact you about your order and provide customer support. We do not sell your data.

## Who can see it

Store staff with admin access, and our courier partner (name, phone and address only, to deliver your parcel). Payment receipts are kept in private storage and are visible to store staff only.

## How we protect it

The website uses HTTPS. Passwords are handled by our authentication provider and are never visible to us. Access to orders and receipts is restricted to authorised staff.

## Your choices

You can update your profile and addresses in My Account. To have your account or data removed, contact us on WhatsApp or by email.

## Contact

Questions about your data: {{email}}`,

  terms: `## Orders

An order is confirmed once our team accepts it. For EasyPaisa / JazzCash orders this happens after the payment is verified. We may cancel an order if an item is out of stock or a payment cannot be verified; any payment received is then refunded as described in our Refund policy.

## Prices

Prices are in Pakistani Rupees (PKR). The price, delivery charge and any discount shown at checkout are the amounts you pay.

## Payments

We accept the payment methods shown at checkout. For wallet payments, send the exact amount to the account shown on your order page and submit the Transaction ID and receipt. We never ask for your PIN or OTP.

## Coupons

Coupons have their own conditions (minimum order, validity, number of uses) and cannot be exchanged for cash.

## Delivery, returns and refunds

See our Shipping policy, Return policy and Refund policy.

## Product images

Colours may look slightly different on different screens.`,
};

/** Default announcement line (Admin → Settings can replace it). */
export const DEFAULT_ANNOUNCEMENT = "Delivery across Pakistan in {{shipping_time_pakistan}} · Worldwide shipping in {{shipping_time_worldwide}}";
