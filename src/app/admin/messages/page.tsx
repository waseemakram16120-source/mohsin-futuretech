import type { Metadata } from "next";
import Link from "next/link";
import { AdminInbox } from "@/components/admin/AdminInbox";
import { ContactInbox } from "@/components/admin/ContactInbox";
import { AdminPageHeader } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/auth";
import { getContactMessages } from "@/lib/admin/contact";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Messages" };

type Props = { searchParams: Promise<{ c?: string; tab?: string }> };

const TABS = [
  { id: "chat", label: "Live chat", href: "/admin/messages" },
  { id: "contact", label: "Contact form", href: "/admin/messages?tab=contact" },
  { id: "archived", label: "Archived", href: "/admin/messages?tab=archived" },
] as const;

export default async function AdminMessagesPage({ searchParams }: Props) {
  await requireAdmin("/admin/messages");
  const { c, tab } = await searchParams;
  const current = tab === "contact" || tab === "archived" ? tab : "chat";
  const initial = typeof c === "string" && /^[0-9a-f-]{36}$/i.test(c) ? c : null;
  return (
    <div>
      <AdminPageHeader
        title="Messages"
        description={
          current === "chat"
            ? "Live chat with customers. New messages appear automatically; keep this page open while you're available."
            : "Messages sent from the Contact us page. Reply by email or WhatsApp, then archive them."
        }
      />
      <nav aria-label="Message type" className="mb-6 flex gap-1 border-b border-stone">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={t.href}
            aria-current={current === t.id ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-4 py-2.5 text-sm font-medium",
              current === t.id ? "border-ink text-ink" : "border-transparent text-ink-soft hover:text-ink",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {current === "chat" ? (
        <AdminInbox initialId={initial} />
      ) : (
        <ContactInbox messages={await getContactMessages(current === "archived" ? "archived" : "inbox")} archived={current === "archived"} />
      )}
    </div>
  );
}
