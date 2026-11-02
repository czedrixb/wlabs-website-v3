import { test, expect, type Locator } from "@playwright/test";

// The UEducation logo is a raster PNG (911x192, ~4.75:1) standing in for
// every logo slot (brand.ts's PLACEHOLDER note), while every `.logo-h` box
// is sized for the W Labs SVG's ~2.7:1 ratio. An `<img>` with CSS width AND
// height stretches raster content to fill the box (SVGs letterbox via
// preserveAspectRatio, which is why W Labs never showed it) — so the uedu
// wordmark rendered horizontally distorted in the header, mobile masthead
// and footer. Fix: `object-fit:contain` on the base `.logo-h` rule
// (site.css), which covers all three render sites — the only places
// brand.logo.* is ever drawn (OrganizationJsonLd emits a URL, /og renders
// text, the wmark/dp-mark watermarks are sprite SVGs with their own
// viewBox).
//
// Brand is driven via x-forwarded-host, same idiom as
// wos366-domain-brand.spec.ts.

const UEDU_HOST = "ueducation.co.kr";

/** Passes iff the painted image cannot be distorted: either the element box
 * matches the asset's intrinsic ratio, or object-fit preserves the ratio
 * inside a mismatched box. */
async function expectNotStretched(img: Locator) {
  await expect(img).toBeVisible();
  const m = await img.evaluate((el) => {
    const i = el as HTMLImageElement;
    const r = i.getBoundingClientRect();
    return {
      naturalWidth: i.naturalWidth,
      naturalHeight: i.naturalHeight,
      boxWidth: r.width,
      boxHeight: r.height,
      objectFit: getComputedStyle(i).objectFit,
    };
  });
  expect(m.naturalWidth, "image must have loaded").toBeGreaterThan(0);
  const naturalRatio = m.naturalWidth / m.naturalHeight;
  const boxRatio = m.boxWidth / m.boxHeight;
  const ratioMatches = Math.abs(boxRatio - naturalRatio) / naturalRatio < 0.02;
  const fitPreserves = m.objectFit === "contain" || m.objectFit === "scale-down";
  expect(
    ratioMatches || fitPreserves,
    `logo would distort: natural ${naturalRatio.toFixed(2)}:1 in a ` +
      `${boxRatio.toFixed(2)}:1 box with object-fit:${m.objectFit}`,
  ).toBe(true);
}

test.describe("UEducation logo keeps its aspect ratio everywhere", () => {
  test.use({ extraHTTPHeaders: { "x-forwarded-host": UEDU_HOST } });

  test("desktop header lockup is not stretched", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/ko");
    const logo = page.locator("header .lockup img.logo-h");
    await expect(logo).toHaveAttribute("src", "/site/brand/uedu/logo.png");
    await expectNotStretched(logo);
  });

  test("footer logo is not stretched", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/ko");
    const logo = page.locator("footer img.logo-h");
    await logo.scrollIntoViewIfNeeded();
    await expectNotStretched(logo);
  });

  test("mobile masthead logo is not stretched", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/ko");
    // Below 744px the desktop header is display:none and the sticky
    // masthead carries the lockup instead (Masthead.tsx).
    const logo = page.locator(".sp-mhead img.logo-h");
    await expectNotStretched(logo);
  });

  test("inner pages (work, company, legal) are not stretched either", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const path of ["/ko/work", "/ko/company", "/ko/legal/terms"]) {
      await page.goto(path);
      await expectNotStretched(page.locator("header .lockup img.logo-h"));
    }
  });
});

// object-fit:contain lands on the shared .logo-h rule, so prove the W Labs
// SVG lockup (which was never stretched — SVGs letterbox) still renders.
test.describe("W Labs lockup unaffected by the fix", () => {
  test("default-host header logo still renders, undistorted", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/ko");
    const logo = page.locator("header .lockup img.logo-h");
    await expect(logo).toHaveAttribute("src", "/site/logo/primary-land.svg");
    await expectNotStretched(logo);
  });
});
