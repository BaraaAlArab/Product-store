// Mirrors backend/utils/phone.js so the form catches mistakes before the
// request is sent. The server remains the source of truth.
export const PHONE_EXAMPLE = "+961 70 123 456";

export const PHONE_FORMAT_MESSAGE = `Enter your phone number with the country code, e.g. ${PHONE_EXAMPLE}.`;

export function normalizePhone(value) {
  if (typeof value !== "string") return null;

  const input = value.trim();
  if (!input.startsWith("+")) return null;

  const compact = input.replace(/[\s().-]/g, "");
  if (!/^\+[1-9]\d{6,14}$/.test(compact)) return null;

  return compact;
}
