/**
 * Delivery countries (Phase 5). Every country libphonenumber knows, named in
 * English, Pakistan first. Pakistan keeps its own rules (03xx mobile, flat
 * delivery charge, COD / JazzCash / Easypaisa); every other country uses
 * international phone numbers and a shipping fee confirmed by the store.
 */
import { getCountries, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/min";

export const HOME_COUNTRY = "PK";

const displayNames = new Intl.DisplayNames(["en"], { type: "region" });

export const COUNTRIES: ReadonlyArray<{ code: string; name: string }> = (() => {
  const list = getCountries()
    .filter((c) => c !== HOME_COUNTRY)
    .map((code) => ({ code, name: displayNames.of(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
  return [{ code: HOME_COUNTRY, name: displayNames.of(HOME_COUNTRY) ?? "Pakistan" }, ...list];
})();

const CODES = new Set(COUNTRIES.map((c) => c.code));

export function isCountryCode(code: string): boolean {
  return CODES.has(code);
}

export function countryName(code: string | null | undefined): string {
  if (!code) return "";
  return displayNames.of(code.toUpperCase()) ?? code;
}

export function isInternational(country: string | null | undefined): boolean {
  return (country ?? HOME_COUNTRY).toUpperCase() !== HOME_COUNTRY;
}

/**
 * A valid number for `country` in E.164 form (+447911123456), or null. A
 * number typed with its own +code (e.g. a Pakistani mobile for a UK address)
 * is accepted as long as it is valid for its own country.
 */
export function normalizeIntlPhone(input: string | null | undefined, country: string): string | null {
  const raw = (input ?? "").trim();
  if (!raw || !isCountryCode(country)) return null;
  const parsed = parsePhoneNumberFromString(raw, country as CountryCode);
  if (!parsed || !parsed.isValid()) return null;
  return parsed.number;
}

/** Postal codes abroad: letters, digits, spaces and dashes, 2–12 characters. */
export const INTL_POSTAL = /^[A-Za-z0-9][A-Za-z0-9 -]{1,11}$/;

/** "+44 7911 123456" for international numbers; Pakistani ones as 0300 1234567. */
export function formatAnyPhone(phone: string): string {
  if (!phone.startsWith("+")) {
    const d = phone.replace(/\D/g, "");
    return /^03\d{9}$/.test(d) ? `${d.slice(0, 4)} ${d.slice(4)}` : phone;
  }
  return parsePhoneNumberFromString(phone)?.formatInternational() ?? phone;
}
