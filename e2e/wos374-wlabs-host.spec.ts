import { test, expect } from "@playwright/test";

import { BRANDS, BRAND_ORIGINS, brandFromHost, isKnownBrandHost } from "../src/lib/site/brand";

// WOS-374: wlabs.space already terminates at the same Node process as
// wsoft.space and serves V3 today, but was missing from WLABS.hosts — so
// BRAND_ORIGINS (and therefore Payload's csrfOrigins, see
// src/lib/deployOrigins.ts) never included it, and any admin write made
// while browsing on that host 403'd. The same gap WOS-366 closed for
// ueducation.co.kr. www.wlabs.space is deliberately NOT part of the fix — it
// does not resolve (NXDOMAIN) — so this file also asserts its absence.
//
// Host is driven with x-forwarded-host against the local dev server, same
// idiom as e2e/wos366-domain-brand.spec.ts and
// e2e/wos372-uedu-rollback.spec.ts — no live DNS needed. The deferred live
// cross-check against the real hostname lives in
// e2e/wos374-wlabs-live.spec.ts (--project=wos374, run after deploy).

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || "admin@wsoftlabs.dev";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || "changeme-admin-123";

test.describe("WOS-374: wlabs.space is a known W Labs host", () => {
  test("WLABS.hosts and BRAND_ORIGINS include wlabs.space, not www.wlabs.space", () => {
    expect(BRANDS.wlabs.hosts).toContain("wlabs.space");
    expect(BRANDS.wlabs.hosts).not.toContain("www.wlabs.space");
    expect(BRAND_ORIGINS).toContain("https://wlabs.space");
    expect(BRAND_ORIGINS).not.toContain("https://www.wlabs.space");

    // The five pre-existing origins must still be present — this is an
    // addition, not a replacement.
    for (const origin of [
      "https://wsoft.space",
      "https://www.wsoft.space",
      "https://ueducation.co.kr",
      "https://www.ueducation.co.kr",
      "https://uedu.wsoft.space",
    ]) {
      expect(BRAND_ORIGINS).toContain(origin);
    }
  });

  // WOS-377 SUPERSEDES the original WOS-374 assertion here, which pinned
  // canonicalOrigin to https://wsoft.space ("adding wlabs.space to the host
  // list must not touch this field"). That was right while both hostnames
  // reached this app. They no longer do: the wsoft.space apex was repointed to
  // Vercel and now serves SkinArch, a different product, so every canonical
  // tag / og:url / sitemap entry built from it advertised a URL that 308s to
  // www.wsoft.space and then 404s. canonicalOrigin had to follow the app onto
  // the hostname that still reaches it.
  test("canonicalOrigin follows the app — now https://wlabs.space", () => {
    expect(BRANDS.wlabs.canonicalOrigin).toBe("https://wlabs.space");
    expect(BRANDS.wlabs.bareHost).toBe("wlabs.space");
  });

  // WOS-378: this is the exact rule src/lib/site/brand.server.ts's siteOrigin
  // constant applies to NEXT_PUBLIC_SERVER_URL's host at build time — pinned
  // directly against the pure helpers so it holds without needing a server at
  // all. production's NEXT_PUBLIC_SERVER_URL is https://wsoft.space; this is
  // what proves the build-time canonical still lands on wlabs.space despite
  // that.
  test("a known W Labs host (wsoft.space) collapses onto the brand's canonical origin", () => {
    expect(isKnownBrandHost("wsoft.space")).toBe(true);
    expect(brandFromHost("wsoft.space").canonicalOrigin).toBe("https://wlabs.space");
  });
});

test.describe("WOS-374: an admin write from wlabs.space no longer 403s", () => {
  // Deliberately REST, driving the `payload-token` session cookie by hand
  // rather than an `Authorization: JWT …` header or the browser admin UI.
  // node_modules/payload/dist/auth/extractJWT.js shows the csrf allowlist is
  // only ever consulted for the `cookie` extraction strategy — a bearer/JWT
  // header skips the Origin check entirely, so that shape doesn't exercise
  // this gate at all (confirmed locally: a JWT-header write succeeds against
  // any Origin, even a clearly disallowed one). A real admin-UI write from a
  // browser authenticates via that same cookie, so this reproduces the real
  // failure: Origin https://wlabs.space can only pass with wlabs.space in
  // BRAND_ORIGINS, making this the one assertion that actually fails before
  // the brand.ts change (403) and passes after it (201/200).
  test("login + draft create/delete succeed with Origin: https://wlabs.space", async ({ page, baseURL }) => {
    const loginRes = await page.request.post("/api/users/login", {
      headers: { Origin: baseURL! },
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    expect(loginRes.ok(), await loginRes.text()).toBeTruthy();
    const { token } = (await loginRes.json()) as { token: string };
    expect(token).toBeTruthy();

    const cookieHeaders = { Cookie: `payload-token=${token}`, Origin: "https://wlabs.space" };
    const slug = `wos-374-wlabs-host-check-${Date.now()}`;

    const createRes = await page.request.post("/api/posts", {
      headers: cookieHeaders,
      data: { title: "WOS-374 wlabs.space CSRF check — safe to delete", slug, _status: "draft" },
    });
    expect(createRes.status(), await createRes.text()).toBe(201);
    const created = (await createRes.json()) as { doc: { id: number } };

    const deleteRes = await page.request.delete(`/api/posts/${created.doc.id}`, {
      headers: cookieHeaders,
    });
    expect(deleteRes.status(), await deleteRes.text()).toBe(200);
  });
});

// WOS-378: brand/canonical no longer actually resolve from
// x-forwarded-host (see brand.server.ts) — W Labs is the fixed build-time
// brand and default, so this describe's x-forwarded-host header is now
// inert rather than load-bearing. Kept (not deleted): it still pins that
// wlabs.space, specifically, renders correctly end-to-end, and the identity
// assertions below pass for the same reason the "unknown host" describe
// does — W Labs is DEFAULT_BRAND.
test.describe("WOS-374/377: wlabs.space resolves W Labs and canonicalizes onto itself", () => {
  test.use({ extraHTTPHeaders: { "x-forwarded-host": "wlabs.space" } });

  test("renders W Labs identity", async ({ page }) => {
    await page.goto("/ko");
    const logo = page.locator("footer img.logo-h");
    await expect(logo).toHaveAttribute("src", "/site/logo/land-dark.svg");
    await expect(logo).toHaveAttribute("alt", "W Labs");

    const legal = page.locator(".foot-legal");
    await expect(legal).toContainText("387-87-03701");
  });

  // WOS-378 SUPERSEDES this test's original shape. Canonical/og:url used to
  // be resolved per-request from x-forwarded-host (the same `headers()` call
  // that was silently defeating generateStaticParams on company/[panel] and
  // legal/[doc] — see brand.server.ts). It's a build-time constant now
  // (siteOrigin), so driving x-forwarded-host no longer has any effect on
  // this output — asserted explicitly below rather than just removed. The
  // live wlabs.space cross-check (what the baked origin equals in
  // production) lives in e2e/wos374-wlabs-live.spec.ts (--project=wos374,
  // post-deploy); here, baseURL IS the baked origin
  // (playwright.config.ts's webServer sets NEXT_PUBLIC_SERVER_URL: baseURL).
  test("canonical and og:url come from the baked origin, not the request host", async ({ page, baseURL }) => {
    await page.goto("/ko");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      new RegExp(`^${baseURL!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`),
    );
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      "content",
      new RegExp(`^${baseURL!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`),
    );
  });

  test("sitemap and robots emit https://wlabs.space", async ({ page }) => {
    const sitemap = await page.request.get("/sitemap.xml");
    const sitemapText = await sitemap.text();
    expect(sitemapText).toContain("https://wlabs.space");
    // The whole point of the change: no sitemap entry may still advertise the
    // apex, which now resolves to a different product.
    expect(sitemapText).not.toContain("https://wsoft.space");

    const robots = await page.request.get("/robots.txt");
    expect(await robots.text()).toContain("Sitemap: https://wlabs.space/sitemap.xml");
  });
});

test.describe("WOS-374: the other brand hosts are unaffected", () => {
  // WOS-377: wsoft.space stays in WLABS.hosts deliberately (see brand.ts), so
  // it is still a KNOWN host and the pure helper still collapses it onto the
  // brand's canonical origin — pinned above by the "a known W Labs host
  // (wsoft.space) collapses..." test. In practice a request can no longer
  // arrive on this host at all.
  //
  // WOS-378: the live render tree's canonical no longer varies by
  // x-forwarded-host at all (it's the build-time siteOrigin — see the
  // "canonical and og:url come from the baked origin" test above), so this
  // used to be a live cross-check of the same collapse and is now redundant
  // with the pure helper test. Kept only as a guard that wsoft.space still
  // behaves like any other W Labs host end-to-end (no stray per-host branch
  // reappears), not as a canonical-value assertion.
  test.describe("wsoft.space", () => {
    test.use({ extraHTTPHeaders: { "x-forwarded-host": "wsoft.space" } });
    test("still renders W Labs, canonical from the baked origin", async ({ page, baseURL }) => {
      await page.goto("/ko");
      const logo = page.locator("footer img.logo-h");
      await expect(logo).toHaveAttribute("alt", "W Labs");
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        new RegExp(`^${baseURL!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`),
      );
    });
  });

  // Unaffected by WOS-378: ueducation.co.kr/uedu.wsoft.space are rewritten to
  // the frozen Nuxt snapshot (public/legacy/, WOS-372) before next.config.ts
  // ever lets the request reach this app's render tree — this asserts that
  // snapshot's own static <link rel="canonical">, not anything
  // brand.server.ts resolves.
  test.describe("uedu.wsoft.space", () => {
    test.use({ extraHTTPHeaders: { "x-forwarded-host": "uedu.wsoft.space" } });
    test("still canonicalizes onto ueducation.co.kr", async ({ page }) => {
      await page.goto("/ko");
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https:\/\/ueducation\.co\.kr/);
    });
  });
});
