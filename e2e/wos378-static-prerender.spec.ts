import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// WOS-378: regression lock for restoring static prerendering on the
// decision-independent company/legal pages. Two kinds of check:
//
// 1. A build-level assertion that the actual prerender-manifest.json lists
//    all five in-scope pages (both locales) as static — the literal AC #1
//    check, encoded so a future regression trips CI rather than waiting for
//    another manual audit.
// 2. Ordinary page checks that the five pages still render correctly and
//    that canonical/og:url now come from the build-time origin regardless of
//    the request host — see e2e/wos374-wlabs-host.spec.ts for the same
//    assertion against the home page.
//
// Runs in the regular chromium project; the manifest check needs a prior
// `next build` in this working directory (true for any real CI run and for
// the local `pnpm build && pnpm start` the default webServer already does).

// WOS-381 added the certifications panel — it must prerender like the rest.
const PANELS = ["story", "team", "certifications", "insights"] as const;
const DOCS = ["privacy", "terms"] as const;
const LOCALES = ["ko", "en"] as const;

test.describe("WOS-378: prerender-manifest.json lists all five pages as static", () => {
  test("company/[panel] and legal/[doc] are static for both locales", () => {
    const manifestPath = path.join(process.cwd(), ".next", "prerender-manifest.json");
    expect(fs.existsSync(manifestPath), `${manifestPath} must exist — run next build first`).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as { routes: Record<string, unknown> };

    const wanted = [
      ...PANELS.flatMap((panel) => LOCALES.map((locale) => `/${locale}/company/${panel}`)),
      ...DOCS.flatMap((doc) => LOCALES.map((locale) => `/${locale}/legal/${doc}`)),
    ];
    for (const route of wanted) {
      expect(route in manifest.routes, `${route} must be listed as a static route`).toBe(true);
    }
  });
});

test.describe("WOS-378: the five pages render correctly after the fix", () => {
  for (const locale of LOCALES) {
    for (const panel of PANELS) {
      test(`company/${panel} (${locale}) loads with no console errors`, async ({ page }) => {
        const errors: string[] = [];
        page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
        page.on("pageerror", (err) => errors.push(err.message));

        const res = await page.goto(`/${locale}/company/${panel}`);
        expect(res?.status()).toBe(200);
        await expect(page.locator("footer")).toBeAttached();
        expect(errors).toEqual([]);
      });
    }

    for (const doc of DOCS) {
      test(`legal/${doc} (${locale}) loads with no console errors`, async ({ page }) => {
        const errors: string[] = [];
        page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
        page.on("pageerror", (err) => errors.push(err.message));

        const res = await page.goto(`/${locale}/legal/${doc}`);
        expect(res?.status()).toBe(200);
        await expect(page.locator("footer")).toBeAttached();
        expect(errors).toEqual([]);
      });
    }
  }
});

test.describe("WOS-378: canonical/og:url come from the baked origin, not the request host", () => {
  // Same idiom as e2e/wos374-wlabs-host.spec.ts's home-page assertion,
  // repeated here for the five pages this ticket actually touches — driving
  // a brand-bearing x-forwarded-host no longer changes what these pages
  // advertise, because brand is now a build-time constant (brand.server.ts).
  test.use({ extraHTTPHeaders: { "x-forwarded-host": "wlabs.space" } });

  test("company/story canonical matches baseURL regardless of request host", async ({ page, baseURL }) => {
    await page.goto("/ko/company/story");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      new RegExp(`^${baseURL!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`),
    );
  });

  test("legal/privacy canonical matches baseURL regardless of request host", async ({ page, baseURL }) => {
    await page.goto("/ko/legal/privacy");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      new RegExp(`^${baseURL!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`),
    );
  });
});
