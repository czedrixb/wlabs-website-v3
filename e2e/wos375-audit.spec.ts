import { test, expect, type Page } from "@playwright/test";
import fs from "fs";
import path from "path";

// WOS-375: Phase-3 performance/responsive/SEO audit of the decision-independent
// pages — company/story, company/team, company/insights, legal/privacy,
// legal/terms (header, siteNav, footer, trust badges, fonts and canonical/
// OG/JSON-LD ride along on all of them via SiteChrome). /work and its product/
// project/service pages are deliberately NOT in this matrix — the roadmap
// defers their Phase 3 pass until the single-product direction is settled.
//
// Reuses the WOS-351 sweep's idioms (settle/lazyScroll/soft-assertion/
// merge-on-disk report) rather than reinventing them — see
// e2e/wos351-qa-sweep.spec.ts. Unlike that spec's "qa" project, this one is
// NOT gated on E2E_BASE_URL: the whole before/after measurement story runs
// against the local `pnpm build && pnpm start` server this config already
// stands up, though E2E_BASE_URL still works for a post-deploy pass.
//
//   pnpm exec playwright test e2e/wos375-audit.spec.ts --project=wos375
//   E2E_BASE_URL=https://wlabs.space pnpm exec playwright test e2e/wos375-audit.spec.ts --project=wos375
const SCREENSHOT_DIR = process.env.E2E_SCREENSHOT_DIR || "e2e/screenshots/wos375";
const REPORT_PATH = path.join(SCREENSHOT_DIR, "audit-report.json");

const DEVICES = [
  ["pc", { width: 1440, height: 900 }],
  ["tablet", { width: 834, height: 1194 }],
  ["mobile", { width: 390, height: 844 }],
] as const;
// Narrow-width tier (Tier B): site.css is mobile-first with its first
// breakpoint at 744px, and 390 is forgiving — 320 is where the sticky SegNav
// row, the StoryRail axis and the legal-doc tables actually strain. The AC's
// "phone width" bar is satisfied by 390; 320 findings are logged but
// deferrable (see docs/qa/WOS-375-findings.md).
const NARROW_VIEWPORT = { width: 320, height: 568 } as const;

const LOCALES = ["ko", "en"] as const;

type Route = { id: string; path: (locale: string) => string };

// Keep in sync by hand with scripts/wos375-lighthouse.mjs's own ROUTES —
// deliberately not shared, since that script has no test-runner dependency.
const ROUTES: Route[] = [
  { id: "company-story", path: (l) => `/${l}/company/story` },
  { id: "company-team", path: (l) => `/${l}/company/team` },
  { id: "company-insights", path: (l) => `/${l}/company/insights` },
  { id: "legal-privacy", path: (l) => `/${l}/legal/privacy` },
  { id: "legal-terms", path: (l) => `/${l}/legal/terms` },
];

// Noise that is not a site defect — same allowlist as wos351-qa-sweep.spec.ts.
const CONSOLE_IGNORE: RegExp[] = [
  /_vercel\/(insights|speed-insights)/i,
  /third-party cookie/i,
  /ERR_BLOCKED_BY_CLIENT/i,
];
const RESPONSE_IGNORE: RegExp[] = [/_vercel\//i];

type ReportRow = Record<string, unknown>;
const rows: ReportRow[] = [];

function saveReport() {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  let existing: ReportRow[] = [];
  try {
    existing = JSON.parse(fs.readFileSync(REPORT_PATH, "utf8"));
  } catch {}
  const key = (r: ReportRow) => `${r.tier}|${r.route}|${r.locale}|${r.device ?? ""}`;
  const merged = new Map(existing.map((r) => [key(r), r]));
  for (const r of rows) merged.set(key(r), r);
  fs.writeFileSync(REPORT_PATH, JSON.stringify([...merged.values()], null, 2));
}

async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForTimeout(350);
}

async function lazyScroll(page: Page) {
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.8;
    const max = document.documentElement.scrollHeight;
    for (let y = 0; y < max; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 120));
    }
    window.scrollTo(0, max);
    await new Promise((r) => setTimeout(r, 250));
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(500);
}

function attachNoiseListeners(page: Page, consoleErrors: string[], failedResponses: string[]) {
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (CONSOLE_IGNORE.some((re) => re.test(text))) return;
    consoleErrors.push(text);
  });
  page.on("pageerror", (err) => consoleErrors.push(`pageerror: ${err.message}`));
  page.on("response", (res) => {
    if (res.status() < 400) return;
    const url = res.url();
    if (RESPONSE_IGNORE.some((re) => re.test(url))) return;
    failedResponses.push(`${res.status()} ${url}`);
  });
}

// ---------------------------------------------------------------------------
// Tier A — responsive overflow + basic health, pc/tablet/mobile (30 states)
// ---------------------------------------------------------------------------
for (const locale of LOCALES) {
  for (const [device, viewport] of DEVICES) {
    test.describe(`tier-a ${locale}/${device}`, () => {
      for (const route of ROUTES) {
        test(`${route.id} [${locale}/${device}]`, async ({ page }) => {
          test.setTimeout(90_000);

          const consoleErrors: string[] = [];
          const failedResponses: string[] = [];
          attachNoiseListeners(page, consoleErrors, failedResponses);

          await page.setViewportSize({ ...viewport });
          const targetPath = route.path(locale);
          const res = await page.goto(targetPath, { waitUntil: "load" });
          const status = res?.status() ?? null;
          expect.soft(status, `status for ${targetPath}`).toBe(200);

          await settle(page);
          await lazyScroll(page);

          const overflowPx = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          );
          expect.soft(overflowPx, `horizontal overflow on ${route.id}`).toBeLessThanOrEqual(0);

          const brokenImages = await page.evaluate(() =>
            Array.from(document.images)
              .filter((img) => img.complete && img.naturalWidth === 0 && img.getBoundingClientRect().width > 0)
              .map((img) => img.currentSrc || img.src),
          );
          expect.soft(brokenImages, `broken images on ${route.id}`).toEqual([]);
          expect.soft(consoleErrors, `console errors on ${route.id}`).toEqual([]);
          expect.soft(failedResponses, `failed responses on ${route.id}`).toEqual([]);

          // header / footer / tab bar chrome present at every breakpoint
          await expect.soft(page.locator("footer")).toBeAttached();
          if (device === "mobile") {
            await expect.soft(page.locator("nav.tabbar")).toBeVisible();
          } else {
            await expect.soft(page.locator("header")).toBeVisible();
          }

          let screenshot: string | undefined;
          if (device === "mobile") {
            const dir = path.join(SCREENSHOT_DIR, route.id);
            fs.mkdirSync(dir, { recursive: true });
            screenshot = path.join(dir, `${locale}-${device}.png`);
            await page.screenshot({ path: screenshot, fullPage: true });
          }

          rows.push({
            tier: "A",
            route: route.id,
            locale,
            device,
            url: targetPath,
            status,
            overflowPx,
            brokenImages,
            consoleErrors,
            failedResponses,
            screenshot,
          });
          saveReport();
        });
      }
    });
  }
}

// ---------------------------------------------------------------------------
// Tier B — narrow-width (320px) overflow only, no screenshots (10 states)
// ---------------------------------------------------------------------------
for (const locale of LOCALES) {
  test.describe(`tier-b ${locale}/320`, () => {
    for (const route of ROUTES) {
      test(`${route.id} [${locale}/320]`, async ({ page }) => {
        test.setTimeout(60_000);
        await page.setViewportSize(NARROW_VIEWPORT);
        const targetPath = route.path(locale);
        await page.goto(targetPath, { waitUntil: "load" });
        await settle(page);
        await lazyScroll(page);

        const overflowPx = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        // Soft on purpose — see this file's header: 320px findings are
        // loggable-but-deferrable, the AC bar is 390px.
        expect.soft(overflowPx, `320px horizontal overflow on ${route.id}`).toBeLessThanOrEqual(0);

        rows.push({ tier: "B", route: route.id, locale, device: "320", url: targetPath, overflowPx });
        saveReport();
      });
    }
  });
}

// ---------------------------------------------------------------------------
// Tier C — head/SEO, structured data, CWV cross-check, pc only (10 states)
// ---------------------------------------------------------------------------
test.describe("tier-c structured data + head + CWV", () => {
  // Collected across all Tier C states so the duplicate-company-metadata
  // finding can be checked mechanically instead of eyeballed.
  const titlesByLocale: Record<string, Record<string, string>> = { ko: {}, en: {} };
  const descriptionsByLocale: Record<string, Record<string, string>> = { ko: {}, en: {} };

  for (const locale of LOCALES) {
    for (const route of ROUTES) {
      test(`${route.id} [${locale}/pc] head + JSON-LD + CWV`, async ({ page }) => {
        test.setTimeout(60_000);

        await page.addInitScript(() => {
          (window as unknown as { __wos375: { lcp: number; cls: number } }).__wos375 = {
            lcp: 0,
            cls: 0,
          };
          new PerformanceObserver((list) => {
            const entries = list.getEntries() as PerformanceEntry[];
            const last = entries[entries.length - 1];
            if (last) (window as unknown as { __wos375: { lcp: number } }).__wos375.lcp = last.startTime;
          }).observe({ type: "largest-contentful-paint", buffered: true });
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries() as (PerformanceEntry & {
              hadRecentInput?: boolean;
              value?: number;
            })[]) {
              if (!entry.hadRecentInput) {
                (window as unknown as { __wos375: { cls: number } }).__wos375.cls += entry.value ?? 0;
              }
            }
          }).observe({ type: "layout-shift", buffered: true });
        });

        await page.setViewportSize({ width: 1440, height: 900 });
        const targetPath = route.path(locale);
        await page.goto(targetPath, { waitUntil: "load" });
        await settle(page);
        await lazyScroll(page);

        const cwv = await page.evaluate(
          () => (window as unknown as { __wos375: { lcp: number; cls: number } }).__wos375,
        );

        // --- canonical + hreflang ---
        const canonical = page.locator('link[rel="canonical"]');
        await expect.soft(canonical).toHaveCount(1);
        const canonicalHref = await canonical.getAttribute("href");
        expect.soft(canonicalHref, "canonical is absolute").toMatch(/^https?:\/\//);

        const hreflangKo = await page.locator('link[rel="alternate"][hreflang="ko"]').getAttribute("href");
        const hreflangEn = await page.locator('link[rel="alternate"][hreflang="en"]').getAttribute("href");
        expect.soft(hreflangKo, "hreflang ko present + absolute").toMatch(/^https?:\/\//);
        expect.soft(hreflangEn, "hreflang en present + absolute").toMatch(/^https?:\/\//);
        // x-default recorded, not asserted, pre-fix — see findings doc.
        const xDefault = await page
          .locator('link[rel="alternate"][hreflang="x-default"]')
          .getAttribute("href")
          .catch(() => null);

        // --- title/description uniqueness across company panels ---
        const title = await page.title();
        const description = await page
          .locator('meta[name="description"]')
          .getAttribute("content");
        titlesByLocale[locale][route.id] = title;
        descriptionsByLocale[locale][route.id] = description ?? "";

        // --- OG/Twitter ---
        const ogTitle = await page.locator('meta[property="og:title"]').getAttribute("content");
        const ogDescription = await page
          .locator('meta[property="og:description"]')
          .getAttribute("content");
        const ogImage = await page.locator('meta[property="og:image"]').getAttribute("content");
        const twitterCard = await page.locator('meta[name="twitter:card"]').getAttribute("content");
        expect.soft(ogTitle, "og:title present").toBeTruthy();
        expect.soft(ogDescription, "og:description present").toBeTruthy();
        expect.soft(ogImage, "og:image present").toBeTruthy();
        expect.soft(twitterCard, "twitter:card present").toBeTruthy();
        if (ogImage) {
          const ogRes = await page.request.get(ogImage);
          expect.soft(ogRes.status(), "og:image fetches 200").toBe(200);
          expect
            .soft(ogRes.headers()["content-type"], "og:image is an image")
            .toContain("image/");
        }

        // --- JSON-LD ---
        const ldBlocks = page.locator('script[type="application/ld+json"]');
        const ldCount = await ldBlocks.count();
        expect.soft(ldCount, "exactly one JSON-LD block").toBe(1);

        if (ldCount >= 1) {
          const raw = await ldBlocks.first().textContent();
          // Hard assertion on purpose — invalid JSON-LD is silently ignored
          // by every real consumer, so a parse failure must fail loudly.
          const data = JSON.parse(raw!);

          expect(data["@context"]).toBe("https://schema.org");
          expect(data["@type"]).toBe("Organization");
          expect.soft(typeof data.name === "string" && data.name.length > 0).toBeTruthy();

          const allowedKeys = new Set([
            "@context",
            "@type",
            "name",
            "url",
            "logo",
            "description",
            "inLanguage",
            "identifier",
            "sameAs",
          ]);
          const extraKeys = Object.keys(data).filter((k) => !allowedKeys.has(k));
          expect.soft(extraKeys, "no unexpected top-level JSON-LD keys").toEqual([]);

          // Scheme is asserted for internal consistency, not literally
          // "https:" — a local http://127.0.0.1 run self-canonicalizes to
          // http (brand.server.ts's documented behavior for an unrecognized
          // host); only a known brand host forces https. Compare against
          // the canonical's own protocol instead of hard-coding one.
          const canonicalProtocol = canonicalHref ? new URL(canonicalHref).protocol : "https:";
          const orgUrl = new URL(data.url);
          expect.soft(orgUrl.protocol).toBe(canonicalProtocol);
          if (canonicalHref) {
            expect.soft(orgUrl.origin, "JSON-LD url origin matches canonical origin").toBe(
              new URL(canonicalHref).origin,
            );
          }

          const logoUrl = new URL(data.logo);
          expect.soft(logoUrl.protocol).toBe(canonicalProtocol);
          const logoRes = await page.request.get(data.logo);
          expect.soft(logoRes.status(), "JSON-LD logo fetches 200").toBe(200);
          expect
            .soft(logoRes.headers()["content-type"], "JSON-LD logo is an image")
            .toContain("image/");

          expect.soft(typeof data.description === "string" && data.description.length > 0).toBeTruthy();
          expect.soft(data.description.length, "description SERP-length sane").toBeLessThanOrEqual(300);

          expect.soft(data.inLanguage).toMatch(/^(ko|en)(-[A-Za-z]{2})?$/);
          const htmlLang = await page.evaluate(() => document.documentElement.lang);
          expect.soft(data.inLanguage.slice(0, 2)).toBe(htmlLang.slice(0, 2));

          if (data.identifier) {
            expect.soft(data.identifier["@type"]).toBe("PropertyValue");
            expect.soft(data.identifier.propertyID).toBe("D-U-N-S");
            expect.soft(data.identifier.value).toMatch(/^\d{9}$/);
          }
          if (data.sameAs) {
            expect.soft(Array.isArray(data.sameAs)).toBeTruthy();
            for (const url of data.sameAs as string[]) {
              expect.soft(url).toMatch(/^https:\/\//);
            }
            expect.soft(new Set(data.sameAs).size, "sameAs has no duplicates").toBe(data.sameAs.length);
          }
        }

        rows.push({
          tier: "C",
          route: route.id,
          locale,
          device: "pc",
          url: targetPath,
          title,
          description,
          canonicalHref,
          hreflangKo,
          hreflangEn,
          xDefaultPresent: Boolean(xDefault),
          ldCount,
          lcpMs: cwv.lcp,
          cls: cwv.cls,
        });
        saveReport();
      });
    }

    // One assertion per locale, after all five routes in it have run —
    // the mechanized form of the duplicate-company-metadata finding.
    test(`company panel titles/descriptions are pairwise distinct [${locale}]`, async () => {
      test.setTimeout(10_000);
      const panels = ["company-story", "company-team", "company-insights"];
      const titles = panels.map((id) => titlesByLocale[locale][id]).filter(Boolean);
      const descriptions = panels.map((id) => descriptionsByLocale[locale][id]).filter(Boolean);
      if (titles.length < panels.length) {
        test.skip(true, "run the tier-c head tests first in this file for this locale");
      }
      expect.soft(new Set(titles).size, `distinct <title> across company panels [${locale}]`).toBe(
        titles.length,
      );
      expect
        .soft(new Set(descriptions).size, `distinct <meta description> across company panels [${locale}]`)
        .toBe(descriptions.length);
    });
  }

  test("sitemap.xml carries all five in-scope paths with both alternates", async ({ page }) => {
    const res = await page.request.get("/sitemap.xml");
    expect(res.status()).toBe(200);
    const body = await res.text();
    for (const route of ROUTES) {
      // withLocale() puts <loc> on the Korean URL — see src/app/sitemap.ts.
      const koPath = route.path("ko");
      expect.soft(body, `${route.id} present in sitemap`).toContain(koPath);
    }
    expect.soft(body).toContain('hreflang="en"');
    expect.soft(body).toContain('hreflang="ko"');
  });
});
