import { test, expect } from "@playwright/test";

// WOS-374: the live cross-check against the real wlabs.space hostname — same
// shape as e2e/wos366-live-hosts.spec.ts and e2e/wos356-wsoft-space.spec.ts
// (its own unauthenticated Playwright project, skipped without
// E2E_BASE_URL), run explicitly once this branch is deployed. The local,
// DNS-independent coverage (including the actual CSRF 403-to-200 proof) lives
// in e2e/wos374-wlabs-host.spec.ts — this file exists only to prove the real
// hostname behaves the same way real DNS/TLS/Apache actually route it.
//
// Run with:
//   E2E_BASE_URL=https://wlabs.space pnpm exec playwright test \
//     e2e/wos374-wlabs-live.spec.ts --project=wos374
test.skip(!process.env.E2E_BASE_URL, "WOS-374 live-hosts check only runs against a live E2E_BASE_URL");

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || "admin@wsoftlabs.dev";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || "changeme-admin-123";

test.describe("WOS-374/377 live: wlabs.space renders W Labs and canonicalizes to itself", () => {
  test("https://wlabs.space/ko renders W Labs identity, canonicalizes to https://wlabs.space", async ({
    playwright,
  }) => {
    const request = await playwright.request.newContext();
    const res = await request.get("https://wlabs.space/ko");
    expect(res.ok()).toBeTruthy();
    const html = await res.text();
    expect(html).toContain("387-87-03701");
    expect(html).toContain('content="https://wlabs.space');
    expect(html).not.toContain('content="https://wsoft.space');
    await request.dispose();
  });

  test("https://wlabs.space/sitemap.xml and /robots.txt emit https://wlabs.space", async ({ playwright }) => {
    const request = await playwright.request.newContext();
    const sitemapRes = await request.get("https://wlabs.space/sitemap.xml");
    expect(sitemapRes.ok()).toBeTruthy();
    const sitemapText = await sitemapRes.text();
    expect(sitemapText).toContain("https://wlabs.space");
    expect(sitemapText).not.toContain("https://wsoft.space");

    const robotsRes = await request.get("https://wlabs.space/robots.txt");
    expect(robotsRes.ok()).toBeTruthy();
    expect(await robotsRes.text()).toContain("Sitemap: https://wlabs.space/sitemap.xml");
    await request.dispose();
  });

  // WOS-377: the real regression this whole change exists to fix. Payload
  // stamps serverURL (= NEXT_PUBLIC_SERVER_URL, build-inlined) onto every
  // absolute media URL, so a stale value points the admin's thumbnails at a
  // hostname that is no longer this app. The public site hides it — mediaPath()
  // strips the origin back off for next/image — so this asserts the admin's
  // own shape: the upload's URL must be same-origin with the host serving it.
  test("admin media URLs resolve on wlabs.space, not a foreign origin", async ({ playwright }) => {
    const request = await playwright.request.newContext();
    const res = await request.get("https://wlabs.space/api/media?limit=1&depth=0", {
      headers: { Origin: "https://wlabs.space" },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
    const body = (await res.json()) as { docs: { url?: string; sizes?: Record<string, { url?: string }> }[] };
    const doc = body.docs[0];
    expect(doc, "no media uploaded — seed one before running this check").toBeTruthy();

    const urls = [doc.url, ...Object.values(doc.sizes ?? {}).map((s) => s?.url)].filter(
      (u): u is string => Boolean(u),
    );
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      expect(url, "media URL must not point at the repointed apex").not.toContain("wsoft.space");
      // Resolve it the way the admin would, and require a real image back.
      const abs = url.startsWith("http") ? url : `https://wlabs.space${url}`;
      const fileRes = await request.get(abs);
      expect(fileRes.status(), `${abs} did not serve`).toBe(200);
      expect(fileRes.headers()["content-type"] ?? "").toContain("image/");
    }
    await request.dispose();
  });

  // AC: Payload admin save from wlabs.space returns 200, not 403. Cookie
  // auth, not an Authorization header — see wos374-wlabs-host.spec.ts's
  // comment: extractJWT.js only consults the csrf allowlist for the `cookie`
  // extraction strategy, the one a real admin-UI write actually uses.
  test("admin login + a post save/delete succeed with no CSRF 403 on wlabs.space", async ({ page }) => {
    const loginRes = await page.request.post("https://wlabs.space/api/users/login", {
      headers: { Origin: "https://wlabs.space" },
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    expect(loginRes.ok(), await loginRes.text()).toBeTruthy();
    const { token } = (await loginRes.json()) as { token: string };
    expect(token).toBeTruthy();

    const cookieHeaders = { Cookie: `payload-token=${token}`, Origin: "https://wlabs.space" };
    const slug = `wos-374-wlabs-live-check-${Date.now()}`;

    const createRes = await page.request.post("https://wlabs.space/api/posts", {
      headers: cookieHeaders,
      data: { title: "WOS-374 wlabs.space live check — safe to delete", slug, _status: "draft" },
    });
    expect(createRes.status(), await createRes.text()).toBe(201);
    const created = (await createRes.json()) as { doc: { id: number } };

    const deleteRes = await page.request.delete(`https://wlabs.space/api/posts/${created.doc.id}`, {
      headers: cookieHeaders,
    });
    expect(deleteRes.status(), await deleteRes.text()).toBe(200);
  });

  // WOS-377: the original WOS-374 case here asserted "wsoft.space still
  // renders W Labs identity, unaffected". It does not any more — the apex was
  // repointed to Vercel and serves SkinArch. Asserting the old behaviour would
  // just fail; asserting the new one would be this repo testing a product it
  // does not own. What IS worth pinning is the thing that bit us: W Labs
  // content must no longer claim that hostname as its own.
  test("wsoft.space is no longer this app, and nothing here claims it", async ({ playwright }) => {
    const request = await playwright.request.newContext();
    const res = await request.get("https://wlabs.space/ko");
    const html = await res.text();
    expect(html).not.toContain("https://wsoft.space");
    await request.dispose();
  });
});
