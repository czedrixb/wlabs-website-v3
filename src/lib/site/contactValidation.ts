// WOS-389: the email/phone rules the inquiry form's "email or phone,
// either one is enough" requirement needs on both sides of the wire —
// src/components/site/contact/useInquirySubmit.ts (client) and
// src/app/api/contact/route.ts (server) both import these instead of each
// keeping its own copy, so the two validations can't drift apart.

/** Same pattern useInquirySubmit.ts already used for its email check. */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Digits, spaces, `+ ( ) . -`, optional leading `+`, 7+ characters —
 * the character-set half of the handoff's rule. The digit-count half
 * (isValidPhone below) is separate: this alone would accept a 7-character
 * string of mostly punctuation. */
export const PHONE_RE = /^\+?[\d\s().-]{7,}$/;

export function isValidEmail(value: string): boolean {
  return value !== "" && EMAIL_RE.test(value);
}

/** The handoff's phone rule is two checks, not one: the allowed character
 * set above, AND at least 7 actual digits (so "1-2-3-4-5-6-7" — 7 chars,
 * mostly dashes — still fails). */
export function isValidPhone(value: string): boolean {
  if (value === "" || !PHONE_RE.test(value)) return false;
  const digits = value.match(/\d/g)?.length ?? 0;
  return digits >= 7;
}
