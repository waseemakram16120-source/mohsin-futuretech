/**
 * Payment marks shown in the footer ("We accept").
 *
 * Only methods that work RIGHT NOW are shown (decided in code from the
 * payment settings; cards appear only once a card gateway is live).
 *
 * OFFICIAL LOGOS: brand rules require the official artwork, unchanged.
 * To show a logo, put the official SVG from the brand's merchant / brand
 * centre into public/payment-marks/ and set `artwork` below, e.g.
 *   artwork: "/payment-marks/visa.svg"
 * Sources: Visa Brand Center, Mastercard Brand Center, and the JazzCash /
 * Easypaisa merchant kits (ask the client's account manager).
 * While `artwork` is null, a text badge with the brand name is shown.
 */
export const PAYMENT_MARKS = [
  { id: "cod", label: "Cash on Delivery", artwork: null },
  { id: "jazzcash", label: "JazzCash", artwork: null },
  { id: "easypaisa", label: "Easypaisa", artwork: null },
  { id: "visa", label: "Visa", artwork: null },
  { id: "mastercard", label: "Mastercard", artwork: null },
] as const satisfies readonly { id: string; label: string; artwork: string | null }[];

export type PaymentMarkId = (typeof PAYMENT_MARKS)[number]["id"];
