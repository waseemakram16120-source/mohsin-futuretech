"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "@/lib/z";
import { adminActionError } from "@/lib/admin/auth";
import { adminErrorMessage } from "@/lib/admin/errors";
import { CONTACT_STATUSES } from "@/lib/contact/schema";
import { ORDER_STATUSES } from "@/lib/domain";
import { REVIEW_STATUSES } from "@/lib/reviews/schema";
import { CATALOG_TAG } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";

export interface AdminResult {
  ok: boolean;
  message: string;
}

const statusSchema = z.object({
  orderId: z.string().uuid(),
  to: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(500).optional().default(""),
});

/** Proposal §7 workflow; the database enforces the allowed transitions. */
export async function changeOrderStatus(input: z.input<typeof statusSchema>): Promise<AdminResult> {
  const denied = await adminActionError();
  if (denied) return { ok: false, message: denied };
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Invalid request." };
  const { error } = await (await createClient()).rpc("update_order_status", {
    p_order_id: parsed.data.orderId,
    p_to: parsed.data.to,
    p_note: parsed.data.note || null,
  });
  if (error) return { ok: false, message: adminErrorMessage(error.message) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Order status updated." };
}

const reviewSchema = z.object({
  paymentId: z.string().uuid(),
  action: z.enum(["approve", "reject", "mark_paid"]),
  note: z.string().trim().max(500).optional().default(""),
});

/** Proposal §6: approve / reject (reason required) / mark COD paid. */
export async function reviewPayment(input: z.input<typeof reviewSchema>): Promise<AdminResult> {
  const denied = await adminActionError();
  if (denied) return { ok: false, message: denied };
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Invalid request." };
  if (parsed.data.action === "reject" && parsed.data.note.length < 3) {
    return { ok: false, message: adminErrorMessage("review_note_required") };
  }
  const { error } = await (await createClient()).rpc("review_payment", {
    p_payment_id: parsed.data.paymentId,
    p_action: parsed.data.action,
    p_note: parsed.data.note || null,
  });
  if (error) return { ok: false, message: adminErrorMessage(error.message) };
  revalidatePath("/admin", "layout");
  const done = { approve: "Payment approved.", reject: "Payment rejected — the customer can now resubmit.", mark_paid: "Marked as paid." };
  return { ok: true, message: done[parsed.data.action] };
}

const shippingFeeSchema = z.object({
  orderId: z.string().uuid(),
  fee: z.coerce.number().min(0).max(1_000_000),
});

/** International order: set the shipping fee; the database recalculates the total. */
export async function setShippingFee(input: z.input<typeof shippingFeeSchema>): Promise<AdminResult> {
  const denied = await adminActionError();
  if (denied) return { ok: false, message: denied };
  const parsed = shippingFeeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: adminErrorMessage("invalid_shipping_fee") };
  const { error } = await (await createClient()).rpc("admin_set_shipping_fee", {
    p_order_id: parsed.data.orderId,
    p_fee: Math.round(parsed.data.fee * 100) / 100,
  });
  if (error) return { ok: false, message: adminErrorMessage(error.message) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Shipping fee saved. The customer now sees the new total." };
}

const paymentLinkSchema = z.object({
  orderId: z.string().uuid(),
  link: z.string().trim().max(500),
});

/** International order: paste (or clear) the payment link shown to the customer. */
export async function setPaymentLink(input: z.input<typeof paymentLinkSchema>): Promise<AdminResult> {
  const denied = await adminActionError();
  if (denied) return { ok: false, message: denied };
  const parsed = paymentLinkSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: adminErrorMessage("invalid_payment_link") };
  const link = parsed.data.link;
  if (link && !/^https:\/\/[^\s<>"]+$/.test(link)) return { ok: false, message: adminErrorMessage("invalid_payment_link") };
  const { error } = await (await createClient()).rpc("admin_set_payment_link", { p_order_id: parsed.data.orderId, p_link: link || null });
  if (error) return { ok: false, message: adminErrorMessage(error.message) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: link ? "Payment link saved. The customer sees it on their order page." : "Payment link removed." };
}

const contactStatusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(CONTACT_STATUSES),
});

/** Contact form messages (Admin → Messages → Contact form). */
export async function setContactStatus(input: z.input<typeof contactStatusSchema>): Promise<AdminResult> {
  const denied = await adminActionError();
  if (denied) return { ok: false, message: denied };
  const parsed = contactStatusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Invalid request." };
  const { error } = await (await createClient()).rpc("admin_set_contact_status", { p_id: parsed.data.id, p_status: parsed.data.status });
  if (error) return { ok: false, message: adminErrorMessage(error.message) };
  revalidatePath("/admin", "layout");
  const done = { new: "Marked as unread.", read: "Marked as read.", archived: "Archived." };
  return { ok: true, message: done[parsed.data.status] };
}

const reviewModerationSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(REVIEW_STATUSES),
});

/** Product reviews: approve / hide / back to pending. */
export async function moderateReview(input: z.input<typeof reviewModerationSchema>): Promise<AdminResult> {
  const denied = await adminActionError();
  if (denied) return { ok: false, message: denied };
  const parsed = reviewModerationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Invalid request." };
  const { error } = await (await createClient()).rpc("admin_moderate_review", { p_id: parsed.data.id, p_status: parsed.data.status });
  if (error) return { ok: false, message: adminErrorMessage(error.message) };
  updateTag(CATALOG_TAG); // product pages and the home page show approved reviews
  revalidatePath("/admin", "layout");
  const done = { approved: "Review approved — it is now on the site.", hidden: "Review hidden from the site.", pending: "Review moved back to pending." };
  return { ok: true, message: done[parsed.data.status] };
}
