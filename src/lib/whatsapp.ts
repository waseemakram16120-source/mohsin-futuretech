/**
 * wa.me link for a number in international format without "+" (e.g.
 * 923001234567). Returns null when the number is missing or malformed so
 * the UI can hide WhatsApp entry points instead of linking nowhere.
 */
export function whatsappLink(number: string | null | undefined, message?: string): string | null {
  const digits = (number ?? "").replace(/\D/g, "");
  if (!/^92\d{10}$/.test(digits)) return null;
  const text = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${digits}${text}`;
}

/**
 * wa.me link for a customer's delivery phone: a Pakistani mobile (03xx...)
 * or an international number stored as +<country code><number>.
 */
export function customerWhatsappLink(phone: string | null | undefined, message?: string): string | null {
  const raw = (phone ?? "").trim();
  if (/^03\d{9}$/.test(raw)) return whatsappLink(`92${raw.slice(1)}`, message);
  if (!/^\+[1-9]\d{7,14}$/.test(raw)) return null;
  const text = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${raw.slice(1)}${text}`;
}
