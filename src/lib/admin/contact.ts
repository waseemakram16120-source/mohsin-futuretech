import "server-only";

import type { ContactStatus } from "@/lib/contact/schema";
import { createClient } from "@/lib/supabase/server";

export interface ContactMessageRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  orderNumber: string | null;
  subject: string | null;
  body: string;
  status: ContactStatus;
  createdAt: string;
}

/** Contact form messages for admins (RLS: admins only). */
export async function getContactMessages(view: "inbox" | "archived"): Promise<ContactMessageRow[]> {
  const supabase = await createClient();
  let q = supabase
    .from("contact_messages")
    .select("id, name, email, phone, order_number, subject, body, status, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  q = view === "archived" ? q.eq("status", "archived") : q.neq("status", "archived");
  const { data, error } = await q;
  if (error) throw new Error("Could not load contact messages", { cause: error });
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    phone: r.phone,
    orderNumber: r.order_number,
    subject: r.subject,
    body: r.body,
    status: r.status,
    createdAt: r.created_at,
  }));
}
