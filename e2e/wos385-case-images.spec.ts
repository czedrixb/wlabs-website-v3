import { test, expect } from "@playwright/test";
import { PROJECTS } from "../src/lib/site/content";

// WOS-385: KindleUp and ToDon't — the two cases WOS-383 left on the
// placeholder — gain real captures, derived from the legacy
// public/images/our-works/updated-* assets by
// scripts/wos385-build-case-shots.mjs into public/site/img/cases/. Scope
// here is those two cases only: card + detail hero show the image instead
// of the .pvis-ph / ProjectArt placeholder in both locales, the hero keeps
// the click-to-zoom contract (same as yumtrack/skin), and the derived
// assets resolve without a 404 (the ticket's acceptance criterion).

const CASE_IDS = ["kindleup", "todont"] as const;

for (const locale of ["ko", "en"] as const) {
  test.describe(`${locale}: WOS-385 case images`, () => {
    test("the kindleup and todont cards show a real image, not the placeholder", async ({ page }) => {
      await page.goto(`/${locale}/work/cases`);
      for (const id of CASE_IDS) {
        const project = PROJECTS.find((p) => p.id === id)!;
        const title = locale === "en" ? project.title.en : project.title.ko;
        const card = page.locator(".pgrid .pcard", { hasText: title });
        await expect(card.locator(".pvis-ph")).toHaveCount(0);
        const img = card.locator(".pvis img");
        await expect(img).toBeVisible();
        await expect(img).toHaveAttribute("src", new RegExp(`${id}\\.webp`));
      }
    });

    for (const id of CASE_IDS) {
      test(`the ${id} detail hero renders the capture with click-to-zoom, not the SVG art`, async ({ page }) => {
        const res = await page.goto(`/${locale}/projects/${id}`);
        expect(res?.status()).toBe(200);
        const head = page.locator(".prod-head");
        await expect(head.locator("svg")).toHaveCount(0);
        const img = head.locator("img");
        await expect(img).toBeVisible();
        await expect(img).toHaveAttribute("src", new RegExp(`${id}\\.webp`));
        // the same zoom contract wos358-case-image.spec.ts locks for yumtrack
        await expect(page.locator("button.prod-visual-trigger")).toBeVisible();
      });
    }
  });
}

test("the derived assets themselves resolve", async ({ page }) => {
  for (const id of CASE_IDS) {
    const res = await page.goto(`/site/img/cases/${id}.webp`);
    expect(res?.status()).toBe(200);
  }
});
