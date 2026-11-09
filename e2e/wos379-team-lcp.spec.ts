import { test, expect } from "@playwright/test";

// WOS-379: /company/team's mobile Lighthouse LCP sat at ~4.8s (perf 80-83)
// while the other four WOS-375 pages scored 93-99 at 1.66-1.82s, and WOS-378's
// static prerendering moved it by 4ms.
//
// The cause was not the roster, the 22 photos or the chrome's layout sampler —
// profiling (scripts/wos379-trace.mjs) put only 21ms of 262ms Style & Layout in
// JS-forced layout at all. It was `.team-panel::before`: Blink records a CSS
// mask image as an image paint on its originating element, and on phones that
// pseudo lands 393px down — inside the first viewport, painting 379x379 — so
// the decorative globe became the LCP element instead of the roster text.
//
// An image LCP that lands after FCP costs Lighthouse's Lantern simulator its
// cheap text-collapse branch (it requires obsFCP === obsLCP *and* type 'text'),
// so it instead treats every request before LCP as render-blocking and
// serialises ~840KB at 1.6Mbps. Dropping the pseudo below 744px returned the
// LCP to the panel's own text: ko/mobile 4752ms -> 1661ms, perf 80 -> 99.
//
// What this locks:
//  - phones: the pseudo does not generate, so it cannot be an LCP candidate
//  - desktop: the globe is untouched (wos336-design-parity.spec.ts asserts the
//    mask there, at Desktop Chrome width)
//  - home: .company-teaser keeps its globe at every width — it sits 7948px
//    down, so it is never an LCP candidate and never had the problem

const MOBILE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

/** The LCP candidates Chrome actually recorded, in order. */
async function lcpCandidates(page: import("@playwright/test").Page, url: string) {
  await page.addInitScript(() => {
    (window as unknown as { __lcp: unknown[] }).__lcp = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        const entry = e as PerformanceEntry & { size: number; url?: string; element?: Element };
        (window as unknown as { __lcp: unknown[] }).__lcp.push({
          size: entry.size,
          url: entry.url || null,
          tag: entry.element?.tagName ?? null,
        });
      }
    }).observe({ type: "largest-contentful-paint", buffered: true });
  });
  await page.goto(url, { waitUntil: "load" });
  // Let any later candidate (an image decoding after first paint) register.
  await page.waitForTimeout(2000);
  return page.evaluate(
    () => (window as unknown as { __lcp: { size: number; url: string | null; tag: string | null }[] }).__lcp,
  );
}

test.describe("WOS-379: company/team mobile LCP", () => {
  test("phone: the globe pseudo does not generate, so no image can be the LCP", async ({ page }) => {
    await page.setViewportSize(MOBILE);
    const candidates = await lcpCandidates(page, "/ko/company/team");

    const display = await page
      .locator(".team-panel")
      .evaluate((el) => getComputedStyle(el, "::before").display);
    expect(display).toBe("none");

    // The regression this guards: any LCP candidate carrying a resource URL
    // means an image beat the text again.
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates.filter((c) => c.url !== null)).toEqual([]);
    expect(candidates.at(-1)?.tag).toBe("P");
  });

  test("desktop: the globe is kept — this was a phone-only trade", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/ko/company/team");
    const before = await page.locator(".team-panel").evaluate((el) => {
      const cs = getComputedStyle(el, "::before");
      return { display: cs.display, mask: cs.maskImage };
    });
    expect(before.display).not.toBe("none");
    expect(before.mask).toContain("globe.webp");
  });

  test("home keeps its globe at both widths — it never had the problem", async ({ page }) => {
    for (const viewport of [MOBILE, DESKTOP]) {
      await page.setViewportSize(viewport);
      await page.goto("/ko");
      const before = await page.locator(".company-teaser").evaluate((el) => {
        const cs = getComputedStyle(el, "::before");
        return { display: cs.display, mask: cs.maskImage };
      });
      expect(before.display, `width ${viewport.width}`).not.toBe("none");
      expect(before.mask, `width ${viewport.width}`).toContain("globe.webp");
    }
  });

  test("home's teaser sits far below the fold, which is why it is immune", async ({ page }) => {
    await page.setViewportSize(MOBILE);
    await page.goto("/ko");
    const offset = await page
      .locator(".company-teaser")
      .evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    // ~7948px at 390 wide. LCP only considers the initial viewport, so the
    // teaser's globe can never become a candidate the way team's did.
    expect(offset).toBeGreaterThan(MOBILE.height * 3);
  });

  test("the roster itself is unchanged by the fix", async ({ page }) => {
    await page.setViewportSize(MOBILE);
    await page.goto("/ko/company/team");
    // WOS-341's counts, re-asserted here because the fix touches this panel.
    await expect(page.locator(".team-group")).toHaveCount(5);
    await expect(page.locator(".member")).toHaveCount(22);
    await expect(page.locator(".member.has-av")).toHaveCount(22);
  });
});
