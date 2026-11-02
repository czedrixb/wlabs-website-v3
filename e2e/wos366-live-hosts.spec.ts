import { test, expect } from "@playwright/test";

// WOS-366: the live cross-check against all five real production hostnames —
// same shape as e2e/wos356-wsoft-space.spec.ts (its own unauthenticated
// Playwright project, skipped without E2E_BASE_URL), run explicitly once the
// Apache vhost is actually serving all five. The local, DNS-independent
// coverage lives in e2e/wos366-domain-brand.spec.ts (driven via
// x-forwarded-host against the dev server) — this file exists only to prove
// the real hostnames behave the same way real DNS/TLS/Apache actually route
// them, not to duplicate that coverage.
//
// Run with:
//   E2E_BASE_URL=https://wsoft.space pnpm exec playwright test \
//     e2e/wos366-live-hosts.spec.ts --project=wos366
test.skip(!process.env.E2E_BASE_URL, "WOS-366 live-hosts check only runs against a live E2E_BASE_URL");

const WLABS_HOSTS = ["wsoft.space", "www.wsoft.space"];
const UEDU_HOSTS = ["ueducation.co.kr", "www.ueducation.co.kr", "uedu.wsoft.space"];

test.describe("WOS-366 live hosts: W Labs identity", () => {
  for (const host of WLABS_HOSTS) {
    test(`https://${host}/ko renders W Labs identity, canonicalizes to https://wsoft.space`, async ({
      playwright,
    }) => {
      const request = await playwright.request.newContext();
      const res = await request.get(`https://${host}/ko`);
      expect(res.ok()).toBeTruthy();
      const html = await res.text();
      expect(html).toContain("387-87-03701");
      expect(html).toContain('content="https://wsoft.space');
      await request.dispose();
    });
  }
});

test.describe("WOS-366 live hosts: UEducation identity", () => {
  for (const host of UEDU_HOSTS) {
    test(`https://${host}/ko renders UEducation identity, canonicalizes to https://ueducation.co.kr`, async ({
      playwright,
    }) => {
      const request = await playwright.request.newContext();
      const res = await request.get(`https://${host}/ko`);
      expect(res.ok()).toBeTruthy();
      const html = await res.text();
      expect(html).toContain("124-87-33297");
      expect(html).not.toContain("387-87-03701");
      expect(html).toContain('content="https://ueducation.co.kr');
      await request.dispose();
    });

    test(`https://${host}/sitemap.xml and /robots.txt emit https://ueducation.co.kr`, async ({ playwright }) => {
      const request = await playwright.request.newContext();
      const sitemapRes = await request.get(`https://${host}/sitemap.xml`);
      expect(sitemapRes.ok()).toBeTruthy();
      expect(await sitemapRes.text()).toContain("https://ueducation.co.kr");

      const robotsRes = await request.get(`https://${host}/robots.txt`);
      expect(robotsRes.ok()).toBeTruthy();
      expect(await robotsRes.text()).toContain("Sitemap: https://ueducation.co.kr/sitemap.xml");
      await request.dispose();
    });
  }
});
