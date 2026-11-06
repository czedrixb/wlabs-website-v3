import { test, expect } from "@playwright/test";

import { BRANDS, BRAND_ORIGINS } from "../src/lib/site/brand";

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

  // WOS-377: this used to assert the opposite — that wlabs.space collapsed
  // ONTO wsoft.space, the known-host collapse www.wsoft.space and
  // uedu.wsoft.space still follow. Now that the apex belongs to a different
  // product, collapsing onto it would hand every W Labs page a canonical URL
  // that 404s, so wlabs.space canonicalizes onto itself.
  test("canonical and og:url are https://wlabs.space", async ({ page }) => {
    await page.goto("/ko");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https:\/\/wlabs\.space/);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", /^https:\/\/wlabs\.space/);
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
  // it is still a KNOWN host and still collapses onto the brand's canonical
  // origin — that origin is just wlabs.space now rather than itself. In
  // practice a request can no longer arrive on this host at all; the case is
  // kept so the collapse is pinned if the apex is ever pointed back.
  test.describe("wsoft.space", () => {
    test.use({ extraHTTPHeaders: { "x-forwarded-host": "wsoft.space" } });
    test("collapses onto the brand canonical origin, https://wlabs.space", async ({ page }) => {
      await page.goto("/ko");
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https:\/\/wlabs\.space/);
    });
  });

  test.describe("uedu.wsoft.space", () => {
    test.use({ extraHTTPHeaders: { "x-forwarded-host": "uedu.wsoft.space" } });
    test("still canonicalizes onto ueducation.co.kr", async ({ page }) => {
      await page.goto("/ko");
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https:\/\/ueducation\.co\.kr/);
    });
  });
});
