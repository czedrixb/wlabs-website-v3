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

  // AC: canonicalOrigin still points at https://wsoft.space — adding
  // wlabs.space to the host list must not touch this field.
  test("canonicalOrigin is unchanged — still https://wsoft.space", () => {
    expect(BRANDS.wlabs.canonicalOrigin).toBe("https://wsoft.space");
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

test.describe("WOS-374: wlabs.space resolves W Labs and canonicalizes onto wsoft.space", () => {
  test.use({ extraHTTPHeaders: { "x-forwarded-host": "wlabs.space" } });

  test("renders W Labs identity", async ({ page }) => {
    await page.goto("/ko");
    const logo = page.locator("footer img.logo-h");
    await expect(logo).toHaveAttribute("src", "/site/logo/land-dark.svg");
    await expect(logo).toHaveAttribute("alt", "W Labs");

    const legal = page.locator(".foot-legal");
    await expect(legal).toContainText("387-87-03701");
  });

  // Known-host collapse, same contract www.wsoft.space and uedu.wsoft.space
  // already follow (brand.server.ts's canonicalOrigin() comment) — not a
  // regression, the confirmed-intended behavior once the host is known.
  test("canonical and og:url collapse onto https://wsoft.space, not wlabs.space", async ({ page }) => {
    await page.goto("/ko");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https:\/\/wsoft\.space/);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", /^https:\/\/wsoft\.space/);
  });

  test("sitemap and robots emit https://wsoft.space", async ({ page }) => {
    const sitemap = await page.request.get("/sitemap.xml");
    expect(await sitemap.text()).toContain("https://wsoft.space");

    const robots = await page.request.get("/robots.txt");
    expect(await robots.text()).toContain("Sitemap: https://wsoft.space/sitemap.xml");
  });
});

test.describe("WOS-374: the other brand hosts are unaffected", () => {
  test.describe("wsoft.space", () => {
    test.use({ extraHTTPHeaders: { "x-forwarded-host": "wsoft.space" } });
    test("still canonicalizes onto itself", async ({ page }) => {
      await page.goto("/ko");
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https:\/\/wsoft\.space/);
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
