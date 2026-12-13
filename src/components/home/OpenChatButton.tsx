"use client";

import { OPEN_CHAT_EVENT } from "@/config/features";

/** Opens the live chat panel (ChatWidget listens for this event). */
export function OpenChatButton({ label, className }: { label: string; className?: string }) {
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new Event(OPEN_CHAT_EVENT))}>
      {label}
    </button>
  );
}
