import { test, expect } from "@playwright/test";

// WOS-366: brand (W Labs vs UEducation) resolves server-side from the
// request host, before first paint — src/lib/site/brand.server.ts reads
// x-forwarded-host (falling back to Host), the same header the production
// Apache vhost actually sets (docs/runbook-wsoft-space.md), so driving it
// here reproduces the real resolution path without needing DNS for a second
// hostname locally. See e2e/wos362-locale-detect.spec.ts for the same
// explicit-header-over-context-default idiom.
//
// This spec runs against the local dev server like any other — no live
// E2E_BASE_URL needed, since nothing here depends on real DNS. The live
// cross-check against all five production hostnames is a separate file:
// e2e/wos366-live-hosts.spec.ts (--project=wos366).

// The UE- variant moved to e2e/wos372-uedu-rollback.spec.ts with the rest of
// the UEducation-host assertions — see the note below.
const REF_RE = { wlabs: /^WL-\d{6}-[A-Z0-9]{4}$/ };

// WOS-372 SUPERSEDED THIS BLOCK.
//
// ueducation.co.kr (and www., and uedu.wsoft.space) no longer render this app
// at all — they serve the restored pre-V3 Nuxt site out of public/legacy/, so
// every assertion that used to live here (V3's footer lockup, the favicon
// link, /ko/legal/terms, V3's sitemap/robots shape, the /api/contact response
// envelope) is now asserting a page this host does not serve.
//
// What WOS-366 actually owns — brand resolution from x-forwarded-host — is
// still live and still tested:
//
//   * W Labs / unknown-host resolution: the describe at the bottom of this
//     file, which is the one that still exercises V3's chrome.
//   * UEducation brand routing on the API surface: the contact submission on
//     a UEducation host still returns a UE- prefixed ref and still resolves
//     CONTACT_RECIPIENT_EMAIL_UEDU — asserted in
//     e2e/wos372-uedu-rollback.spec.ts, through the field-shape shim that
//     host now posts to (src/app/api/legacy-contact/route.ts).
//   * That the host serves the restored site rather than V3 at all:
//     e2e/wos372-uedu-rollback.spec.ts.
//
// Deleted rather than rewritten here, because duplicating those checks would
// leave two files to update the next time the split moves.

test.describe("WOS-366: an aliased UEducation host (uedu.wsoft.space) resolves the same brand", () => {
  test.use({ extraHTTPHeaders: { "x-forwarded-host": "uedu.wsoft.space" } });

  test("canonicalizes onto the one UEducation origin, not its own hostname", async ({ page }) => {
    await page.goto("/ko");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https:\/\/ueducation\.co\.kr/);
  });
});

test.describe("WOS-366: an unknown host still falls back to W Labs, byte-identical to before", () => {
  // No x-forwarded-host override — inherits the local dev server's own Host,
  // an unrecognized (non-brand) hostname, exactly the "any unknown host"
  // branch of the domain map.
  test("footer shows the W Labs logo, legal entity and reg. no.", async ({ page }) => {
    await page.goto("/ko");
    const logo = page.locator("footer img.logo-h");
    await expect(logo).toHaveAttribute("src", "/site/logo/land-dark.svg");
    await expect(logo).toHaveAttribute("alt", "W Labs");

    const legal = page.locator(".foot-legal");
    await expect(legal).toContainText("387-87-03701");
    await expect(legal).toContainText("© 2026 W Labs");
  });

  test("the social row still renders — W Labs has sourced accounts", async ({ page }) => {
    await page.goto("/ko");
    await expect(page.locator(".foot-social")).toHaveCount(1);
  });

  test("og:site_name and JSON-LD still say W Labs", async ({ page }) => {
    await page.goto("/ko");
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "W Labs");
    const jsonLd = await page.locator('script[type="application/ld+json"]').first().innerText();
    expect(JSON.parse(jsonLd).name).toBe("W Labs");
  });

  test("a contact submission is still ref-prefixed WL-", async ({ page }) => {
    const res = await page.request.post("/api/contact", {
      data: {
        source: "contact-form",
        name: "WOS-366 brand check",
        email: "wos366@example.com",
        topic: "general",
        message: "WOS-366 default-brand routing check.",
        consentPrivacy: true,
        locale: "ko",
      },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.ref).toMatch(REF_RE.wlabs);
  });
});
