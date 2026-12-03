import { NextResponse, type NextRequest } from "next/server";
import { TOPICS } from "@/lib/site/content";
import { resolveMailConfig, createTransporter, sendMailChecked } from "@/lib/site/mailer";
import { buildInquiryEmail } from "@/lib/site/inquiryEmail";
import { getBrand } from "@/lib/site/brand.server";
import type { Brand } from "@/lib/site/brand";
import { isValidEmail, isValidPhone } from "@/lib/site/contactValidation";

// WOS-334: replaces v3's inquiry-form `localStorage` stub
// (site/index.html:3481-3501) with a real submission endpoint. Called by
// ContactForm.tsx (src/components/site/contact/ContactForm.tsx).
//
// WOS-337: this used to persist to the `inquiries` Payload collection, which
// was removed along with every other write-only "Site content" collection —
// nothing in the admin ever read Inquiries back either. Validation, the
// honeypot, rate limiting and reCAPTCHA are unchanged; only the storage step
// is gone, and reintroducing persistence means restoring a collection plus a
// migration.
//
// Email (this change): a submission is now also emailed to
// CONTACT_RECIPIENT_EMAIL via Gmail SMTP (see mailer.ts) — ported from
// wsoftlabs-website-v2's own working /api/contact (WOS-286). Sending is
// best-effort: a mail failure or unconfigured environment never changes the
// { ok, ref } response contract ContactForm/ContactSheet/useInquirySubmit
// depend on, it only changes the additive `mail` field. Reserved test
// domains (example.com/net/org, .test, .invalid — RFC 2606) are never
// mailed, so the existing e2e specs (which all submit @example.com
// addresses) can't spam the inbox.
export const dynamic = "force-dynamic";

const RESERVED_TEST_DOMAINS = /@(?:[^@]+\.)?(?:example\.(?:com|net|org)|test|invalid)$/i;

type MailOutcome = "sent" | "skipped" | "failed";

async function sendInquiryMail(input: {
  ref: string;
  source: "contact-form" | "sheet-form";
  name?: string;
  org?: string;
  email?: string;
  phone?: string;
  topic: string;
  message?: string;
  locale: "ko" | "en";
  consentMarketing: boolean;
  brand: Brand;
}): Promise<MailOutcome> {
  // WOS-389: a phone-only contact-form submission has no email to test
  // against the reserved-domain list — it should still mail, not skip.
  if (input.email && RESERVED_TEST_DOMAINS.test(input.email)) return "skipped";

  const config = resolveMailConfig(input.brand);
  if (!config) return "skipped";

  try {
    const transporter = createTransporter(config);
    const { subject, html } = buildInquiryEmail(input);
    // 8s cap: Gmail SMTP is typically 1-3s, and the two browser-driven
    // contact specs assert a WL- ref renders within 15s — this guarantees
    // the mail step can't eat that budget even on a slow send.
    await Promise.race([
      sendMailChecked(transporter, {
        from: `"${input.brand.name} Contact Form" <${config.gmailUser}>`,
        to: config.recipient,
        replyTo: input.email,
        subject,
        html,
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("mail timeout")), 8_000)),
    ]);
    return "sent";
  } catch (err) {
    console.error("Contact inquiry mail failed:", { ref: input.ref, err });
    return "failed";
  }
}

const TOPIC_IDS = new Set(TOPICS.map((t) => t.id));
const MAX_LEN = { name: 200, org: 200, email: 254, phone: 40, message: 4000 };

// In-process only — resets on every deploy/cold start and is per-instance
// on Vercel (Fluid compute can route a burst across several warm
// instances), so this is a speed bump against casual spam, not a hard
// guarantee. A shared store (or Vercel's own firewall rules) is the real
// fix if spam actually materialises — same "be honest about the limit"
// register as payload.config.ts's pool.max comment.
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 5;
const submissionsByIp = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (submissionsByIp.get(ip) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  recent.push(now);
  submissionsByIp.set(ip, recent);
  return recent.length > RATE_LIMIT_MAX;
}

function clientIp(request: NextRequest): string {
  // Next doesn't expose a parsed client IP on NextRequest — read the
  // standard proxy header (Vercel and most reverse proxies set this; the
  // self-hosted deploy sits behind nginx per deploy.sh, same header).
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

function refCode(brand: Brand): string {
  const date = new Date().toISOString().slice(2, 10).replace(/-/g, "");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${brand.refPrefix}${date}-${rand}`;
}

type CaptchaResult = {
  status: "ok" | "skipped" | "unavailable" | "error" | "low-score";
  score?: number;
};

// reCAPTCHA v3 only runs when RECAPTCHA_SECRET is configured — unset in
// every environment today (local dev, CI, e2e), so `skipped` is the normal
// path, not a degraded one. This is what keeps the contact-form e2e spec
// free of a live Google dependency (per the global testing policy).
async function verifyCaptcha(token: unknown): Promise<CaptchaResult> {
  const secret = process.env.RECAPTCHA_SECRET;
  if (!secret) return { status: "skipped" };
  if (typeof token !== "string" || !token) return { status: "unavailable" };

  try {
    const res = await fetch("https://www.google.com/recaptcha/api/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token }),
    });
    const data = (await res.json()) as { success?: boolean; score?: number };
    if (!data.success) return { status: "error" };
    const score = typeof data.score === "number" ? data.score : undefined;
    if (score !== undefined && score < 0.5) return { status: "low-score", score };
    return { status: "ok", score };
  } catch {
    return { status: "error" };
  }
}

function isNonEmptyString(v: unknown, maxLen: number): v is string {
  return typeof v === "string" && v.trim().length > 0 && v.length <= maxLen;
}

export async function POST(request: NextRequest) {
  const brand = await getBrand();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid-json" }, { status: 400 });
  }

  // Honeypot: a field no human fills in (hidden off-screen by ContactForm's
  // CSS, not just visually hidden — see that component). A bot that fills
  // every field gets a fake success instead of a rejection, so it never
  // learns it was caught.
  if (typeof body.website === "string" && body.website.trim() !== "") {
    return NextResponse.json({ ok: true, ref: refCode(brand) });
  }

  const ip = clientIp(request);
  if (isRateLimited(ip)) {
    return NextResponse.json({ ok: false, error: "rate-limited" }, { status: 429 });
  }

  const { name, org, email, phone, message, topic, locale, consentPrivacy, consentMarketing, captchaToken } = body;

  // WOS-336: two forms share this endpoint — the full /contact form and the
  // site-wide #sheet slide-over (v3's slim variant, which has no name field
  // by design). `source` is the submitting form's id, v3's own convention;
  // absent means the pre-sheet contact form for backward compatibility.
  const source = body.source === undefined ? "contact-form" : body.source;
  if (source !== "contact-form" && source !== "sheet-form") {
    return NextResponse.json({ ok: false, error: "invalid-source" }, { status: 400 });
  }

  if (source === "contact-form" && !isNonEmptyString(name, MAX_LEN.name)) {
    return NextResponse.json({ ok: false, error: "invalid-name" }, { status: 400 });
  }
  if (name !== undefined && typeof name === "string" && name.length > MAX_LEN.name) {
    return NextResponse.json({ ok: false, error: "invalid-name" }, { status: 400 });
  }
  // WOS-389: sheet-form keeps its original "email required" rule.
  // contact-form accepts email OR phone — at least one, whichever is
  // present validated — so a phone-only submission (which the old
  // single blanket email check above always 400'd) now passes.
  const phoneStr = typeof phone === "string" ? phone.trim() : "";
  if (source === "sheet-form") {
    if (!isNonEmptyString(email, MAX_LEN.email) || !isValidEmail(email)) {
      return NextResponse.json({ ok: false, error: "invalid-email" }, { status: 400 });
    }
  } else {
    const emailStr = typeof email === "string" ? email.trim() : "";
    if (emailStr === "" && phoneStr === "") {
      return NextResponse.json({ ok: false, error: "invalid-contact" }, { status: 400 });
    }
    if (emailStr !== "" && (emailStr.length > MAX_LEN.email || !isValidEmail(emailStr))) {
      return NextResponse.json({ ok: false, error: "invalid-email" }, { status: 400 });
    }
    if (phoneStr !== "" && (phoneStr.length > MAX_LEN.phone || !isValidPhone(phoneStr))) {
      return NextResponse.json({ ok: false, error: "invalid-phone" }, { status: 400 });
    }
  }
  if (typeof topic !== "string" || !TOPIC_IDS.has(topic)) {
    return NextResponse.json({ ok: false, error: "invalid-topic" }, { status: 400 });
  }
  if (consentPrivacy !== true) {
    return NextResponse.json({ ok: false, error: "consent-required" }, { status: 400 });
  }
  if (org !== undefined && !isNonEmptyString(org, MAX_LEN.org) && org !== "") {
    return NextResponse.json({ ok: false, error: "invalid-org" }, { status: 400 });
  }
  if (message !== undefined && typeof message === "string" && message.length > MAX_LEN.message) {
    return NextResponse.json({ ok: false, error: "invalid-message" }, { status: 400 });
  }
  if (locale !== "ko" && locale !== "en") {
    return NextResponse.json({ ok: false, error: "invalid-locale" }, { status: 400 });
  }

  const captcha = await verifyCaptcha(captchaToken);
  if (captcha.status === "low-score" || captcha.status === "error") {
    return NextResponse.json({ ok: false, error: "captcha-failed" }, { status: 400 });
  }

  const ref = refCode(brand);

  const trimmedName = typeof name === "string" && name.trim() !== "" ? name.trim() : undefined;
  const trimmedOrg = typeof org === "string" && org.trim() !== "" ? org.trim() : undefined;
  // WOS-389: email is no longer guaranteed present (a contact-form
  // submission may be phone-only) — follow the same undefined-when-blank
  // pattern the other optional fields already use, instead of the old
  // unconditional `email.trim()`.
  const trimmedEmail = typeof email === "string" && email.trim() !== "" ? email.trim() : undefined;
  const trimmedPhone = typeof phone === "string" && phone.trim() !== "" ? phone.trim() : undefined;
  const trimmedMessage = typeof message === "string" && message.trim() !== "" ? message.trim() : undefined;

  // No collection to persist to any more (see the header comment) — log the
  // submission so it's at least recoverable from the server log, and return
  // the same { ok, ref } shape the two contact UIs already expect.
  console.info("Contact submission received:", {
    ref,
    topic,
    name: trimmedName,
    org: trimmedOrg,
    email: trimmedEmail,
    phone: trimmedPhone,
    message: trimmedMessage,
    consentMarketing: consentMarketing === true,
    locale,
    source,
    captchaStatus: captcha.status,
    captchaScore: captcha.score,
    ip,
  });

  const mail = await sendInquiryMail({
    ref,
    source: source as "contact-form" | "sheet-form",
    name: trimmedName,
    org: trimmedOrg,
    email: trimmedEmail,
    phone: trimmedPhone,
    topic,
    message: trimmedMessage,
    locale: locale as "ko" | "en",
    consentMarketing: consentMarketing === true,
    brand,
  });

  return NextResponse.json({ ok: true, ref, mail });
}
