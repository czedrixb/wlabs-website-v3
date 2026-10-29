import { test, expect } from "@playwright/test";

// WOS-364: the company location moved from Seoul to Suwon. The six affected
// strings are all v3-harvest copy — the harvest predates the move — so they
// are fixed up in src/lib/site/dictionary.ts by fixLocation(), the same
// post-harvest convention WOS-341 used for the stale headcount. This spec
// asserts the rendered result on every surface the ticket lists, in both
// locales, rather than the dictionary values, so a composition mistake in
// build() (e.g. dropping fixTeamCount while adding fixLocation) is caught.
//
// FAQ answers sit in a CSS collapse, not a conditional render, so they're in
// the DOM whether or not the accordion is open — toContainText reads
// textContent and doesn't need the click.

const CITY = { ko: "수원", en: "Suwon" } as const;
// fixLocation composes with fixTeamCount; both must survive on a4/a5.
const HEADCOUNT = { ko: "22명", en: "22 people" } as const;

// Faq.tsx's item order: 0 what (a1), 1 start, 2 medical, 3 vetted (a4),
// and — inquiry variant only — 4 bilingual (a5).
const A1 = 0;
const A4 = 3;
const A5 = 4;

function answer(page: import("@playwright/test").Page, index: number) {
  return page.locator(".sp-faq2-item").nth(index).locator(".sp-faq2-body p").first();
}

for (const locale of ["ko", "en"] as const) {
  const city = CITY[locale];

  test.describe(`WOS-364 (${locale}): company location reads Suwon`, () => {
    test("footer legal line", async ({ page }) => {
      await page.goto(`/${locale}`);
      await expect(page.locator(".foot-biz")).toContainText(city);
    });

    test("home: company teaser lead and FAQ a1/a4", async ({ page }) => {
      await page.goto(`/${locale}`);
      await expect(page.locator(".company-teaser .lead")).toContainText(city);
      await expect(answer(page, A1)).toContainText(city);
      await expect(answer(page, A4)).toContainText(city);
      await expect(answer(page, A4)).toContainText(HEADCOUNT[locale]);
    });

    test("contact: FAQ a1/a4/a5", async ({ page }) => {
      await page.goto(`/${locale}/contact`);
      await expect(answer(page, A1)).toContainText(city);
      await expect(answer(page, A4)).toContainText(city);
      await expect(answer(page, A5)).toContainText(city);
      await expect(answer(page, A5)).toContainText(HEADCOUNT[locale]);
    });

    test("company/story: story lead", async ({ page }) => {
      await page.goto(`/${locale}/company/story`);
      await expect(page.locator(".story-intro .lead")).toContainText(city);
    });

    // The ticket's last AC: no company-location "Seoul / 서울" left anywhere
    // on the affected routes. textContent, not innerText, so a collapsed FAQ
    // answer can't hide a miss.
    for (const [name, route] of [
      ["home", ""],
      ["contact", "/contact"],
      ["story", "/company/story"],
    ] as const) {
      test(`no Seoul/서울 remains on ${name}`, async ({ page }) => {
        await page.goto(`/${locale}${route}`);
        const text = await page.evaluate(() => document.body.textContent ?? "");
        expect(text).not.toContain("Seoul");
        expect(text).not.toContain("서울");
      });
    }
  });
}
