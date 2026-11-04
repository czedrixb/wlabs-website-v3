import { test, expect } from "@playwright/test";

import { BRANDS } from "../src/lib/site/brand";

// WOS-372: ueducation.co.kr serves the restored pre-V3 site — the legacy Nuxt
// app (wsoftlabs-website-v2 @ a85e5a2), prerendered with UEducation branding
// and packed into public/legacy/ by scripts/wos372-pack-uedu-snapshot.mjs.
// wlabs.space must keep rendering V3 out of the same process.
//
// Host is driven with x-forwarded-host, the header production Apache's
// mod_proxy_http actually sets — the same idiom as
// e2e/wos366-domain-brand.spec.ts, and the reason next.config.ts matches on
// that header rather than `has: { type: "host" }` (which reads the bare Host,
// i.e. 127.0.0.1:3001 behind the proxy).
//
// Runs against the local server like any other spec; the live DNS/TLS
// cross-check stays in e2e/wos366-live-hosts.spec.ts (--project=wos366).

const UEDU_HOST = "ueducation.co.kr";
const UEDU_HEADERS = { "x-forwarded-host": UEDU_HOST };

test.describe("WOS-372: the UEducation hosts serve the restored v2 site", () => {
  test.use({ extraHTTPHeaders: UEDU_HEADERS });

  test('"/" is v2\'s homepage, not V3 and not a redirect to /ko', async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    // v2 never had a locale prefix — the URL must stay at the root.
    expect(new URL(page.url()).pathname).toBe("/");
    await expect(page).toHaveTitle(/UEducation/);
    // The Nuxt app's own hydration root; V3 renders no such element.
    await expect(page.locator("#__nuxt")).toHaveCount(1);
  });

  test("v2's own routes resolve, including the ones nothing links to", async ({ page }) => {
    // /contact-us, /skin_arch and /wiz-assistant are reachable by URL only —
    // the nav renders contact as a modal and the product pages live in a
    // client-side search index — so they are hand-listed in the snapshot's
    // prerender routes. Regression guard for that list.
    for (const path of ["/about-us", "/services", "/products", "/our-projects", "/our-works", "/contact-us", "/skin_arch", "/wiz-assistant", "/privacy-policy", "/terms-conditions"]) {
      const response = await page.goto(path);
      expect(response?.status(), `${path} should render`).toBe(200);
      await expect(page.locator("#__nuxt"), `${path} should be the Nuxt app`).toHaveCount(1);
    }
  });

  test("the page carries UEducation's legal identity, never W Labs'", async ({ page }) => {
    await page.goto("/terms-conditions");
    const body = page.locator("body");
    await expect(body).toContainText("유에듀케이션");
    await expect(body).not.toContainText("387-87-03701");
  });

  test("SEO metadata is UEducation's and well-formed", async ({ page }) => {
    // Both of these were wrong in the first cut of the snapshot and only
    // showed up by reading the served HTML, so they are pinned here.
    //
    // The canonical had a doubled slash (v2 joined a trailing-slashed baseUrl
    // with a leading-slashed path), and useStructuredData.js emitted W Labs'
    // logo — a file that is not even in this snapshot — in its JSON-LD.
    await page.goto("/");

    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(canonical).toBe("https://ueducation.co.kr/");
    expect(await page.locator('meta[property="og:url"]').getAttribute("content")).toBe(
      "https://ueducation.co.kr/",
    );
    expect(await page.locator('meta[property="og:site_name"]').getAttribute("content")).toBe(
      "UEducation",
    );

    const html = await page.content();
    expect(html, "W Labs' logo must not be referenced").not.toContain("w-labs-logo");
    expect(html, "no doubled slash in absolute URLs").not.toMatch(/ueducation\.co\.kr\/\//);

    const orgLd = await page
      .locator('script[type="application/ld+json"]')
      .first()
      .textContent();
    const org = JSON.parse(orgLd ?? "{}");
    expect(org.name).toBe("UEducation");
    expect(org.logo).toContain("/images/logos/uedu.png");
  });

  test("/ko and /en redirect to the unprefixed root", async ({ page }) => {
    for (const path of ["/ko", "/en"]) {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      expect(new URL(page.url()).pathname, `${path} should land on /`).toBe("/");
    }
  });

  test("V3-era deep links land on their v2 equivalents", async ({ page }) => {
    const moves: [string, string][] = [
      ["/ko/company/story", "/about-us"],
      ["/ko/work/services", "/services"],
      ["/ko/contact", "/contact-us"],
      ["/ko/legal/privacy", "/privacy-policy"],
      ["/ko/legal/terms", "/terms-conditions"],
      ["/ko/products/wiz", "/wiz-assistant"],
      ["/ko/products/skinarch", "/skin_arch"],
    ];
    for (const [from, to] of moves) {
      await page.goto(from);
      expect(new URL(page.url()).pathname, `${from} should land on ${to}`).toBe(to);
    }
  });

  test("sitemap and robots come from the snapshot and name ueducation.co.kr", async ({ page }) => {
    const sitemap = await page.request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    const xml = await sitemap.text();
    expect(xml).toContain("https://ueducation.co.kr/");
    expect(xml).not.toContain("wsoft.space");
    // V3's own sitemap advertises routes that do not exist on this host.
    expect(xml).not.toContain("/ko/work/");

    const robots = await page.request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    expect(await robots.text()).toContain("ueducation.co.kr");
  });

  test("the inquiry form's endpoint accepts v2's field shape", async ({ page }) => {
    // v2 posts first_name/last_name/subject and has no topic or consent
    // field, which this app's own /api/contact rejects outright — hence the
    // shim at /api/legacy-contact. @example.com is never actually mailed.
    const response = await page.request.post("/api/contact", {
      data: {
        first_name: "Test",
        last_name: "Visitor",
        email: "wos372@example.com",
        phone: "01000000000",
        company: "QA",
        subject: "Snapshot check",
        message: "WOS-372 e2e",
      },
    });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.ref).toMatch(/^UE-\d{6}-[A-Z0-9]{4}$/);
    expect(body.mail).toBe("skipped");
  });

  test("an unknown path gets v2's 404, not V3's", async ({ page }) => {
    const response = await page.goto("/no-such-page-wos372");
    expect(response?.status()).toBe(404);
    await expect(page.locator("#__nuxt")).toHaveCount(1);
  });
});

test.describe("WOS-372: wlabs.space is untouched", () => {
  // No x-forwarded-host at all: brandFromHost falls back to W Labs, which is
  // also what an unknown host gets. The snapshot must not leak here.
  test('"/" still negotiates a locale and renders V3', async ({ page }) => {
    await page.goto("/");
    expect(new URL(page.url()).pathname).toMatch(/^\/(ko|en)$/);
    await expect(page.locator("#__nuxt")).toHaveCount(0);
  });

  test("V3's own routes and sitemap still answer", async ({ page }) => {
    const response = await page.goto("/ko/company/story");
    expect(response?.status()).toBe(200);
    await expect(page.locator("#__nuxt")).toHaveCount(0);

    const sitemap = await page.request.get("/sitemap.xml");
    expect(await sitemap.text()).toContain("/ko/work/");
  });

  test("/api/contact still takes V3's field shape", async ({ page }) => {
    const response = await page.request.post("/api/contact", {
      data: {
        name: "Test Visitor",
        email: "wos372-wlabs@example.com",
        topic: "general",
        message: "WOS-372 regression",
        consentPrivacy: true,
        source: "contact-form",
        locale: "ko",
      },
    });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.ref).toMatch(/^WL-\d{6}-[A-Z0-9]{4}$/);
  });
});

test.describe("WOS-372: host list drift guard", () => {
  // next.config.ts cannot import brand.ts (it is loaded by the Next CLI,
  // outside the app's module graph and path aliases), so its host regex is a
  // literal. This is what stops the two drifting apart silently.
  test("every UEDU host in brand.ts matches next.config.ts's regex", () => {
    const configRe = new RegExp(
      String.raw`^(?:[^,]*,\s*)?(?:www\.)?(?:ueducation\.co\.kr|uedu\.wsoft\.space)$`,
    );
    for (const host of BRANDS.uedu.hosts) {
      expect(configRe.test(host), `${host} must be matched by next.config.ts`).toBe(true);
    }
    for (const host of BRANDS.wlabs.hosts) {
      expect(configRe.test(host), `${host} must NOT be matched`).toBe(false);
    }
  });
});
