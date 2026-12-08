/**
 * Home page features strip (Phase 4): four cards under the hero.
 *
 * Edit the wording here. Variables in {{double braces}} are filled in when
 * the page is built:
 *   {{pakistanTime}}   policies.shippingTimes.pakistan  (src/config/policies.ts)
 *   {{worldwideTime}}  policies.shippingTimes.worldwide
 *   {{freeDeliveryMin}} free-delivery threshold from Admin → Settings
 *   {{paymentMethods}} the payment methods that work right now (checkout)
 *   {{businessHours}}  policies.businessHours
 *
 * Icons are simple generic line icons, never a company's logo.
 */
import type { IconName } from "@/components/ui/Icon";

export type FeatureAction =
  | { kind: "link"; href: string; label: string }
  /** Opens the live chat panel (the chat button in the corner). */
  | { kind: "chat"; label: string };

export type FeatureCardConfig = {
  key: string;
  icon: IconName;
  title: string;
  text: string;
  action?: FeatureAction;
};

export const FEATURE_CARDS: readonly FeatureCardConfig[] = [
  {
    key: "pakistan",
    icon: "truck",
    title: "Delivery across Pakistan",
    text: "Delivered in {{pakistanTime}}. Free on orders of {{freeDeliveryMin}} or more.",
    action: { kind: "link", href: "/shipping-policy", label: "Shipping details" },
  },
  {
    key: "worldwide",
    icon: "globe",
    title: "Worldwide shipping",
    text: "We ship to customers abroad in {{worldwideTime}}.",
    action: { kind: "link", href: "/shipping-policy#worldwide-shipping", label: "International shipping" },
  },
  {
    key: "payments",
    icon: "wallet",
    title: "Pay your way",
    text: "{{paymentMethods}}.",
  },
  {
    key: "chat",
    icon: "chat",
    title: "Live chat",
    text: "Questions about size or an order? Chat with us, {{businessHours}}.",
    action: { kind: "chat", label: "Start a chat" },
  },
];

/** Name of the browser event that opens the live chat panel. */
export const OPEN_CHAT_EVENT = "mft:open-chat";
