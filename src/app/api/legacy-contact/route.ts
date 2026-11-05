import { NextResponse, type NextRequest } from "next/server";

import { getBrand } from "@/lib/site/brand.server";
import { buildInquiryEmail } from "@/lib/site/inquiryEmail";
import { createTransporter, resolveMailConfig, sendMailChecked } from "@/lib/site/mailer";

// WOS-372: the restored pre-V3 UEducation site posts its inquiry form to
// /api/contact with v2's field shape. next.config.ts rewrites that to here on
// the UEducation hosts only, so this app's own /api/contact — and with it
// wlabs.space's live contact form — is not touched.
//
// A shim rather than widening /api/contact, because the two contracts barely
// overlap. v2 sends first_name/last_name/phone/company/subject/message and
// has no notion of a topic or a privacy consent; v3's handler hard-requires
// `name`, a `topic` from TOPICS, and `consentPrivacy === true`, and would
// reject every legacy submission with 400.
//
// What this does keep from v3 is the part that matters operationally: the
// brand-aware recipient routing in mailer.ts (resolveMailConfig reads
// brand.recipientEnvVar -> CONTACT_RECIPIENT_EMAIL_UEDU, falling back to the
// shared CONTACT_RECIPIENT_EMAIL) and the same HTML body builder. v2 mailed
// every UEducation inquiry to contact@wsoft.space with a "sent from
// wsoft.space" footer regardless of host — that bug is not restored.
export const dynamic = "force-dynamic";

const MAX = { name: 200, email: 254, phone: 60, org: 200, message: 5000 } as const;

function str(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Mirrors /api/contact: RFC-2606 reserved domains are never actually mailed,
// so e2e can exercise the endpoint without sending anything.
const RESERVED = /@(?:example\.(?:com|net|org)|test|invalid|localhost)$/i;

function refCode(prefix: string): string {
  const now = new Date();
  const yy = String(now.getUTCFullYear()).slice(2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  let rand = "";
  for (let i = 0; i < 4; i++) {
    rand += "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".charAt(Math.floor(Math.random() * 32));
  }
  return `${prefix}${yy}${mm}${dd}-${rand}`;
}

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "invalid-json" }, { status: 400 });
  }

  const email = str(body.email, MAX.email);
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ success: false, error: "invalid-email" }, { status: 400 });
  }

  const name = [str(body.first_name, MAX.name), str(body.last_name, MAX.name)]
    .filter(Boolean)
    .join(" ")
    .slice(0, MAX.name);
  const message = str(body.message, MAX.message);
  const subject = str(body.subject, MAX.name);

  const brand = await getBrand();
  const ref = refCode(brand.refPrefix);

  // v2's form has no topic field. "general" is a real TOPICS id, so the
  // email renders a proper label instead of echoing a raw string.
  const { subject: mailSubject, html } = buildInquiryEmail({
    ref,
    source: "contact-form",
    name: name || undefined,
    org: str(body.company, MAX.org) || undefined,
    email,
    phone: str(body.phone, MAX.phone) || undefined,
    topic: "general",
    message: subject ? `${subject}\n\n${message}` : message,
    locale: "ko",
    consentMarketing: false,
    brand,
  });

  if (RESERVED.test(email)) {
    return NextResponse.json({ success: true, ref, mail: "skipped" });
  }

  const config = resolveMailConfig(brand);
  if (!config) {
    // Match v2, which threw a 500 when mail credentials were missing rather
    // than reporting a success it could not back up (WOS-286).
    return NextResponse.json({ success: false, error: "mail-not-configured" }, { status: 500 });
  }

  try {
    await sendMailChecked(createTransporter(config), {
      from: `"${brand.name} Contact Form" <${config.gmailUser}>`,
      to: config.recipient,
      replyTo: email,
      subject: mailSubject,
      html,
    });
  } catch (error) {
    console.error("[legacy-contact] send failed", { ref, error });
    return NextResponse.json({ success: false, error: "send-failed", ref }, { status: 500 });
  }

  return NextResponse.json({ success: true, ref, mail: "sent" });
}
