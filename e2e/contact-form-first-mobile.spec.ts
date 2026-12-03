import { test, expect } from "@playwright/test";

// On mobile the contact page's inquiry form used to sit below the whole
// 공명 찾기 finder (dials + results) at the foot of the card; it now renders
// first (CSS order:-1 on .sp-tuner-form inside the <744px media block),
// so a visitor on a phone meets the ask before the optional finder.
// Desktop keeps the original work-out-what-you-need-then-say-who-you-are
// order. Covers only this reorder (per the global testing policy's
// "focus only on the changes") — the tuner→form value hand-off is
// position-independent React state and stays covered by
// contact-tuner.spec.ts.

test.describe("mobile: the inquiry form leads the finder card", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const locale of ["ko", "en"] as const) {
    test(`${locale}: #contact-form renders above the tuner dials and results`, async ({ page }) => {
      await page.goto(`/${locale}/contact`);
      const form = await page.locator("#contact-form").boundingBox();
      const dials = await page.locator("#sp-tuner-dials").boundingBox();
      const results = await page.locator("#sp-tuner-svc-grid").boundingBox();
      expect(form, "#contact-form has a box").toBeTruthy();
      expect(dials, "#sp-tuner-dials has a box").toBeTruthy();
      expect(results, "#sp-tuner-svc-grid has a box").toBeTruthy();
      expect(form!.y + form!.height, "form sits fully above the dials").toBeLessThanOrEqual(dials!.y);
      expect(form!.y + form!.height, "form sits fully above the results").toBeLessThanOrEqual(results!.y);
    });
  }
});

test.describe("desktop: original order unchanged", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("ko: #contact-form still renders below the tuner dials", async ({ page }) => {
    await page.goto("/ko/contact");
    const form = await page.locator("#contact-form").boundingBox();
    const dials = await page.locator("#sp-tuner-dials").boundingBox();
    expect(form).toBeTruthy();
    expect(dials).toBeTruthy();
    expect(form!.y, "form starts below the dials").toBeGreaterThanOrEqual(dials!.y + dials!.height);
  });
});
