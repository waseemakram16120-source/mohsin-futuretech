/** Admin-facing text for database error codes (safe to show). */
const MESSAGES: Record<string, string> = {
  forbidden: "You don't have permission to do that.",
  invalid_transition: "That status change isn't allowed from the order's current status.",
  payment_not_verified: "Approve the payment first — a JazzCash, Easypaisa or payment link order can be confirmed only after its payment is verified.",
  order_not_found: "Order not found.",
  payment_not_found: "Payment not found.",
  payment_superseded: "This payment record has been replaced by a newer submission. Refresh the page.",
  invalid_payment_action: "That action isn't possible for this payment's current status.",
  review_note_required: "Write a reason (at least 3 characters) so the customer knows what to fix.",
  order_closed: "This order is cancelled or returned.",
  note_too_long: "The note is too long.",
  invalid_quantity: "Enter a whole number that is not zero.",
  stock_negative: "Stock can't go below zero.",
  variant_not_found: "Variant not found.",
  contact_not_found: "Message not found.",
  review_not_found: "Review not found.",
  not_international: "This is a Pakistan order. Its delivery charge is set automatically.",
  shipping_fee_locked: "The shipping fee can't be changed once the customer has paid or the order has moved on.",
  invalid_shipping_fee: "Enter a shipping fee in rupees (0 or more).",
  payment_link_locked: "The payment link can't be changed after the payment is approved or the order is closed.",
  invalid_payment_link: "Paste a full payment link that starts with https://",
};

export function adminErrorMessage(code: string | undefined | null): string {
  return (code && MESSAGES[code]) || "Something went wrong. Please try again.";
}
