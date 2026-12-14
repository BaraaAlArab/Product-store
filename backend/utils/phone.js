// Phone numbers are stored in a single canonical form so that
// "+961 70 123 456" and "+961-70-123456" count as the same number.
export const PHONE_EXAMPLE = "+961 70 123 456";

export const PHONE_FORMAT_MESSAGE = `Enter your phone number with the country code, e.g. ${PHONE_EXAMPLE}.`;

/**
 * Returns the compact international form ("+96170123456") or null when the
 * value is not a plausible E.164 number.
 */
export function normalizePhone(value) {
  if (typeof value !== "string") return null;

  const input = value.trim();
  if (!input.startsWith("+")) return null;

  // Accept the separators people normally type, then require:
  // +, a country-code digit 1-9, and 6-14 more digits (7-15 total, E.164 max).
  const compact = input.replace(/[\s().-]/g, "");
  if (!/^\+[1-9]\d{6,14}$/.test(compact)) return null;

  return compact;
}
