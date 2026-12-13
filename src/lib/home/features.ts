import { FEATURE_CARDS, type FeatureCardConfig } from "@/config/features";
import { PAYMENT_METHOD_LABELS, type AnyPaymentMethod } from "@/config/store";
import { policies } from "@/config/policies";
import { formatPrice } from "@/lib/format";

export type FeatureCard = Omit<FeatureCardConfig, "text"> & { text: string };

export type FeatureContext = {
  freeDeliveryMin: number;
  /** Payment methods that work right now, in checkout order. */
  paymentMethods: readonly AnyPaymentMethod[];
};

/** "A", "A or B", "A, B or C". */
export function joinOr(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;
}

/** Fills {{variables}}; an unknown variable is left out rather than shown. */
export function featureCards(ctx: FeatureContext, cards: readonly FeatureCardConfig[] = FEATURE_CARDS): FeatureCard[] {
  const methods = joinOr(ctx.paymentMethods.map((m) => PAYMENT_METHOD_LABELS[m]));
  const vars: Record<string, string> = {
    pakistanTime: policies.shippingTimes.pakistan,
    worldwideTime: policies.shippingTimes.worldwide,
    freeDeliveryMin: formatPrice(ctx.freeDeliveryMin),
    paymentMethods: methods ? `Pay by ${methods}` : "",
    businessHours: policies.businessHours,
  };
  return cards
    .filter((c) => c.key !== "payments" || methods)
    .map((c) => ({
      ...c,
      text: c.text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => vars[name] ?? "").replace(/\s+/g, " ").trim(),
    }));
}
