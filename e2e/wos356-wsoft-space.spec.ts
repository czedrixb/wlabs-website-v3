import { test, expect } from "@playwright/test";

// WOS-356: cutover verification against the real production domain, once
// wsoft.space is pointed at this app. Same shape as wos337-deploy-smoke.spec.ts
// (its own unauthenticated Playwright project, skipped without E2E_BASE_URL) —
// but this one asserts the specific acceptance criteria from the ticket
// rather than a general "does it render" smoke check.
//
// Run with:
//   E2E_BASE_URL=https://wsoft.space pnpm exec playwright test \
//     e2e/wos356-wsoft-space.spec.ts --project=cutover
test.skip(!process.env.E2E_BASE_URL, "WOS-356 cutover check only runs against a live E2E_BASE_URL");

const BASE_URL = process.env.E2E_BASE_URL!;
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || "admin@wsoftlabs.dev";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || "changeme-admin-123";
const REF_RE = /WL-\d{6}-[A-Z0-9]{4}/;

// All five hostnames the VM's Apache vhost serves (same cert, same proxy
// target) — every one of them must now be the new app, not the old Nuxt site.
const ALIASES = ["wsoft.space", "www.wsoft.space", "uedu.wsoft.space", "ueducation.co.kr", "www.ueducation.co.kr"];

test.describe("WOS-356 wsoft.space cutover", () => {
  for (const host of ALIASES) {
    test(`https://${host}/ serves the new app, not Nuxt`, async ({ playwright }) => {
      const request = await playwright.request.newContext();
      const res = await request.get(`https://${host}/`);
      expect(res.ok()).toBeTruthy();
      const poweredBy = res.headers()["x-powered-by"] || "";
      expect(poweredBy).toContain("Next.js");
      expect(poweredBy).not.toContain("Nuxt");
      await request.dispose();
    });
  }

  test("sitemap, robots and canonical/og URLs all use https://wsoft.space", async ({ page }) => {
    const sitemapRes = await page.request.get(`${BASE_URL}/sitemap.xml`);
    expect(sitemapRes.ok()).toBeTruthy();
    const sitemapBody = await sitemapRes.text();
    expect(sitemapBody).toContain("https://wsoft.space");
    expect(sitemapBody).not.toContain("vercel.app");
    expect(sitemapBody).not.toContain("localhost");

    const robotsRes = await page.request.get(`${BASE_URL}/robots.txt`);
    expect(robotsRes.ok()).toBeTruthy();
    expect(await robotsRes.text()).toContain("Sitemap: https://wsoft.space/sitemap.xml");

    await page.goto("/ko");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https:\/\/wsoft\.space/);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", /^https:\/\/wsoft\.space/);
  });

  test("a banner image resolves under https://wsoft.space", async ({ page }) => {
    const res = await page.request.get(`${BASE_URL}/api/getPosts`);
    expect(res.ok()).toBeTruthy();
    const posts = (await res.json()) as Array<{ banner_url?: string }>;
    const withBanner = posts.find((p) => p.banner_url);
    test.skip(!withBanner, "no published post has a banner image yet");
    const bannerUrl = withBanner!.banner_url!;
    expect(bannerUrl.startsWith("https://wsoft.space")).toBe(true);
    const imgRes = await page.request.get(bannerUrl);
    expect(imgRes.ok()).toBeTruthy();
  });

  test("admin login + a post save/delete succeed with no CSRF 403", async ({ page }) => {
    // Deliberately REST, not the browser admin UI (admin-crud.spec.ts covers
    // that) — this isolates exactly the thing NEXT_PUBLIC_SERVER_URL can
    // break (README's "Fixed — admin Save Draft 403" section): Payload
    // matches the request's Origin header against its CSRF allowlist, which
    // is derived from NEXT_PUBLIC_SERVER_URL. An explicit Origin header here
    // reproduces that check regardless of how the request is authenticated.
    const loginRes = await page.request.post(`${BASE_URL}/api/users/login`, {
      headers: { Origin: BASE_URL },
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    expect(loginRes.ok(), await loginRes.text()).toBeTruthy();
    const { token } = (await loginRes.json()) as { token: string };
    expect(token).toBeTruthy();

    const authHeaders = { Authorization: `JWT ${token}`, Origin: BASE_URL };
    const slug = `wos-356-cutover-check-${Date.now()}`;

    const createRes = await page.request.post(`${BASE_URL}/api/posts`, {
      headers: authHeaders,
      data: { title: "WOS-356 cutover check — safe to delete", slug, _status: "draft" },
    });
    expect(createRes.status(), await createRes.text()).toBe(201);
    const created = (await createRes.json()) as { doc: { id: number } };

    const deleteRes = await page.request.delete(`${BASE_URL}/api/posts/${created.doc.id}`, {
      headers: authHeaders,
    });
    expect(deleteRes.status(), await deleteRes.text()).toBe(200);
  });

  test("/ko/contact renders and a live submission sends mail", async ({ page }) => {
    await page.goto("/ko/contact");
    await expect(page.getByRole("heading", { name: "어떤 문제를 풀고 싶으신가요?" })).toBeVisible();

    const res = await page.context().request.post("/api/contact", {
      headers: { Origin: BASE_URL },
      data: {
        source: "contact-form",
        name: "WOS-356 Cutover Smoke Test",
        email: process.env.CONTACT_RECIPIENT_EMAIL || "czedrix@wsoft.space",
        topic: "general",
        message: "WOS-356 wsoft.space cutover verification — ignore, no reply needed.",
        consentPrivacy: true,
        locale: "ko",
      },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.ref).toMatch(REF_RE);
    expect(body.mail).toBe("sent");
  });
});
