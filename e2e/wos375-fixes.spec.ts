import { test, expect } from "@playwright/test";

// WOS-375: regression locks for the Phase-3 audit fixes applied on this
// branch (docs/qa/WOS-375-findings.md S01-S04). Ordinary public-page checks —
// runs in the regular chromium project (admin storage state unused), or
// against any live URL via E2E_BASE_URL.

test.describe("WOS-375 company panel metadata (S01)", () => {
  // The duplicate-metadata defect: all three panels shared company.coH1 /
  // company.coLead2. Each panel now has its own title/description.
  test("story/team/certifications/insights carry distinct titles, not company.coH1 repeated", async ({ page }) => {
    const titles: string[] = [];
    // WOS-381 added the certifications panel — held to the same rule.
    for (const panel of ["story", "team", "certifications", "insights"]) {
      await page.goto(`/ko/company/${panel}`);
      titles.push(await page.title());
    }
    expect(new Set(titles).size, "all four panel titles differ").toBe(4);
  });

  test("story panel title is its own storyH2, not the shared coH1", async ({ page }) => {
    await page.goto("/ko/company/story");
    const title = await page.title();
    const h1 = await page.locator("h1").first().textContent();
    // storyH2 is the panel's own section head — distinct from the visible
    // <h1>, which intentionally stays company.coH1 (layout.tsx).
    expect(title).not.toBe(h1?.trim());
  });
});

test.describe("WOS-375 Organization JSON-LD sameAs (S02)", () => {
  test("/ko carries sameAs with the three known W Labs social URLs", async ({ page }) => {
    await page.goto("/ko");
    const raw = await page.locator('script[type="application/ld+json"]').first().textContent();
    const data = JSON.parse(raw!);
    expect(data.sameAs).toEqual(
      expect.arrayContaining([
        "https://www.facebook.com/wsoftlabs/",
        "https://www.linkedin.com/company/w-labs-inc/posts/",
        "https://www.instagram.com/wsoftlabs/",
      ]),
    );
  });
});

test.describe("WOS-375 x-default hreflang (S03)", () => {
  test("/ko/company/story advertises x-default pointing at the EN url", async ({ page }) => {
    await page.goto("/ko/company/story");
    const href = await page.locator('link[rel="alternate"][hreflang="x-default"]').getAttribute("href");
    expect(href).toMatch(/\/en\/company\/story$/);
  });

  test("an AISEN insight post's languages override is untouched — no x-default added underneath it", async ({
    page,
  }) => {
    await page.goto("/ko/insights/ins-1");
    const xDefault = await page.locator('link[rel="alternate"][hreflang="x-default"]').count();
    expect(xDefault, "insights/[slug]'s explicit languages override carries no x-default").toBe(0);
  });
});
