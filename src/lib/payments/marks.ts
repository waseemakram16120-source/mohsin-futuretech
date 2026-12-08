/**
 * "We accept" payment marks (footer). Pure, unit-tested.
 *
 * Brand guidelines (Visa, Mastercard, JazzCash, Easypaisa) require the
 * OFFICIAL artwork, unmodified — redrawn logos are not allowed. So a mark
 * shows its logo only when the official file has been placed in
 * public/payment-marks/ and listed in src/config/payment-marks.ts; until
 * then it shows a clean text badge with the brand's name.
 */
import { PAYMENT_MARKS, type PaymentMarkId } from "@/config/payment-marks";
import type { PaymentMethod } from "@/config/store";
import type { CardBrand } from "./config";

export interface PaymentMark {
  id: PaymentMarkId;
  label: string;
  artwork: string | null;
}

export function cardBrandsToShow(cards: { brands: CardBrand[]; live: boolean }, providerRegistered: boolean): CardBrand[] {
  return cards.live && providerRegistered ? cards.brands : [];
}

/** Marks for the methods that work right now, in a fixed order. */
export function paymentMarks(methods: readonly PaymentMethod[], cardBrands: readonly CardBrand[]): PaymentMark[] {
  const on = new Set<string>([...methods, ...cardBrands]);
  return PAYMENT_MARKS.filter((m) => on.has(m.id)).map((m) => ({ id: m.id, label: m.label, artwork: m.artwork }));
}
