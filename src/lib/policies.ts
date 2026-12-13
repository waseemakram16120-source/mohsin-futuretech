import { DEFAULT_ANNOUNCEMENT, DEFAULT_POLICY_TEXT, policies, type PolicyKey, type PolicyVariable } from "@/config/policies";
import { formatPrice } from "@/lib/format";
import { whatsappLink } from "@/lib/whatsapp";
import { storeConfig } from "@/config/store";
import type { StoreSettings } from "@/lib/catalog/mappers";

/** A run of text; `placeholder` marks [[To be confirmed: …]] parts, `href` a link. */
export interface Segment {
  text: string;
  placeholder: boolean;
  href?: string;
}

export type PolicyBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; segments: Segment[] }
  | { type: "list"; items: Segment[][] };

const PLACEHOLDER = /\[\[([^\]]{1,300})\]\]/g;

export function policyVariables(s: StoreSettings): Record<PolicyVariable, string> {
  return {
    store_name: s.storeName,
    email: s.email,
    phone: s.phone,
    address: s.address,
    shipping_time_pakistan: policies.shippingTimes.pakistan,
    shipping_time_worldwide: policies.shippingTimes.worldwide,
    delivery_charge: formatPrice(s.deliveryCharge),
    free_delivery_min: formatPrice(s.freeDeliveryMin),
    business_hours: policies.businessHours,
    whatsapp_url: whatsappLink(s.whatsapp) ?? `https://wa.me/${storeConfig.contact.whatsapp}`,
  };
}

/** Replace {{name}} with its value; unknown names are left as written. */
export function fillVariables(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (whole, name: string) => (Object.hasOwn(vars, name) ? vars[name] : whole));
}

const LINK = /\[([^\]\[]{1,200})\]\(([^()\s]{1,500})\)/g;

/** Only web links and links inside the site; anything else stays plain text. */
export function safeHref(href: string): string | null {
  if (href.startsWith("/") && !href.startsWith("//")) return href;
  try {
    const u = new URL(href);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function splitLinks(text: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(LINK)) {
    const href = safeHref(m[2]);
    if (!href) continue;
    if (m.index > last) out.push({ text: text.slice(last, m.index), placeholder: false });
    out.push({ text: m[1], placeholder: false, href });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), placeholder: false });
  return out;
}

export function splitPlaceholders(text: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(PLACEHOLDER)) {
    if (m.index > last) out.push(...splitLinks(text.slice(last, m.index)));
    out.push({ text: m[1].trim(), placeholder: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(...splitLinks(text.slice(last)));
  return out;
}

export function hasPlaceholders(text: string): boolean {
  return /\[\[[^\]]{1,300}\]\]/.test(text);
}

/** Parse the small policy text format (## headings, - bullets, paragraphs). */
export function parsePolicy(text: string): PolicyBlock[] {
  const blocks: PolicyBlock[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flushPara = () => {
    if (para.length) blocks.push({ type: "paragraph", segments: splitPlaceholders(para.join(" ")) });
    para = [];
  };
  const flushList = () => {
    if (list.length) blocks.push({ type: "list", items: list.map(splitPlaceholders) });
    list = [];
  };
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      flushPara();
      flushList();
    } else if (line.startsWith("## ") || line.startsWith("# ")) {
      flushPara();
      flushList();
      blocks.push({ type: "heading", text: line.replace(/^#+\s+/, "") });
    } else if (/^[-*•]\s+/.test(line)) {
      flushPara();
      list.push(line.replace(/^[-*•]\s+/, ""));
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();
  return blocks;
}

/** The text to show for a policy page: admin override, else the default. */
export function policyText(key: PolicyKey, s: StoreSettings): string {
  const custom = s.policyText[key];
  return fillVariables(custom && custom.trim() ? custom : DEFAULT_POLICY_TEXT[key], policyVariables(s));
}

export function announcementText(s: StoreSettings): string {
  return fillVariables(s.announcement ?? DEFAULT_ANNOUNCEMENT, policyVariables(s)).replace(PLACEHOLDER, "").trim();
}
