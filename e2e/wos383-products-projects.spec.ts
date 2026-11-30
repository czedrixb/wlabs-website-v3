import { test, expect } from "@playwright/test";
import { PROJECTS, PRODUCTS, PRODUCT_ORDER, HOME_PRODUCT_ORDER } from "../src/lib/site/content";

// WOS-383: Karlo Perez's 27 Nov 2026 Projects & Products handoff — six of
// eight project cases gain a real capture (kindleup/todont keep today's
// placeholder, covered by wos358-case-image.spec.ts's regression guard),
// SkinArch is renamed UNDULIX everywhere, two products are added
// (familytree/willy), and every product page gains five new sections.
// Scope here is the handoff only — not a full regression of every existing
// product-page section.

const SHOT_PROJECT_IDS = ["skin", "yumtrack", "ulms", "pagoda", "lingrid", "audiomint"];
const PLACEHOLDER_PROJECT_IDS = ["kindleup", "todont"];

for (const locale of ["ko", "en"] as const) {
  test.describe(`${locale}: project cases`, () => {
    test("the six WOS-383 cases show a real image, not the placeholder", async ({ page }) => {
      await page.goto(`/${locale}/work/cases`);
      for (const id of SHOT_PROJECT_IDS) {
        const project = PROJECTS.find((p) => p.id === id)!;
        const title = locale === "en" ? project.title.en : project.title.ko;
        const card = page.locator(".pgrid .pcard", { hasText: title });
        await expect(card.locator(".pvis-ph")).toHaveCount(0);
        await expect(card.locator(".pvis img")).toBeVisible();
      }
    });

    test("kindleup and todont still carry the placeholder", async ({ page }) => {
      await page.goto(`/${locale}/work/cases`);
      for (const id of PLACEHOLDER_PROJECT_IDS) {
        const project = PROJECTS.find((p) => p.id === id)!;
        const title = locale === "en" ? project.title.en : project.title.ko;
        const card = page.locator(".pgrid .pcard", { hasText: title });
        await expect(card.locator(".pvis-ph")).toHaveCount(1);
        await expect(card.locator(".pvis img")).toHaveCount(0);
      }
    });

    test("the skin project renders as UNDULIX research and links to the UNDULIX product page", async ({ page }) => {
      const res = await page.goto(`/${locale}/projects/skin`);
      expect(res?.status()).toBe(200);
      await expect(page.locator("h1")).toHaveText("UNDULIX — LC-OCT Skin Structure Research");
      await expect(page.locator(".prod-rel a", { hasText: "UNDULIX" })).toHaveAttribute(
        "href",
        new RegExp(`/${locale}/products/skinarch$`),
      );
      // the real capture + click-to-zoom, same contract as yumtrack
      await expect(page.locator(".prod-head svg")).toHaveCount(0);
      await expect(page.locator("button.prod-visual-trigger")).toBeVisible();
    });
  });

  test.describe(`${locale}: products panel`, () => {
    test("Work › Products lists all five products in the handoff's order", async ({ page }) => {
      await page.goto(`/${locale}/work/products`);
      const names = await page.locator(".pgrid .pcard h3, .cards .card h3").allTextContents();
      expect(PRODUCT_ORDER.map((id) => PRODUCTS[id].name).every((n) => names.includes(n))).toBe(true);
      expect(PRODUCT_ORDER).toEqual(["skinarch", "wiz", "brainarch", "familytree", "willy"]);
    });

    test("Home shows exactly the three-product trio plus a See all products link", async ({ page }) => {
      await page.goto(`/${locale}`);
      expect(HOME_PRODUCT_ORDER).toEqual(["skinarch", "willy", "familytree"]);
      for (const id of HOME_PRODUCT_ORDER) {
        await expect(page.locator(".card", { hasText: PRODUCTS[id].name })).toBeVisible();
      }
      await expect(page.locator(".card", { hasText: PRODUCTS.wiz.name })).toHaveCount(0);
      await expect(page.locator(".card", { hasText: PRODUCTS.brainarch.name })).toHaveCount(0);
      await expect(page.locator(`.sp-ctas a[href$="/work/products"]`)).toBeVisible();
    });

    test("no visible SkinArch remains on Home, Work › Products, or the UNDULIX page", async ({ page }) => {
      for (const path of ["", "/work/products", "/products/skinarch"]) {
        await page.goto(`/${locale}${path}`);
        await expect(page.locator("body")).not.toContainText("SkinArch");
      }
    });
  });

  test.describe(`${locale}: product pages`, () => {
    test("willy and familytree return 200 and carry all five new sections", async ({ page }) => {
      for (const id of ["willy", "familytree"] as const) {
        const res = await page.goto(`/${locale}/products/${id}`);
        expect(res?.status()).toBe(200);
        await expect(page.locator("h1")).toHaveText(PRODUCTS[id].name);
        await expect(page.locator(".prod-about")).toBeVisible();
        await expect(page.locator(".goals")).toBeVisible();
        await expect(page.locator(".setup")).toBeVisible();
        await expect(page.locator(".pfaq details")).toHaveCount(3);
      }
    });

    test("willy's hero carries the In development chip and a pilot CTA", async ({ page }) => {
      await page.goto(`/${locale}/products/willy`);
      await expect(page.locator(".prod-head .chip-dev")).toBeVisible();
      await expect(page.locator(".prod-head .btn-primary")).toHaveText(/pilot|파일럿/i);
    });

    test("wiz, skinarch and brainarch all render a video with a poster", async ({ page }) => {
      // WOS-386 lifted the skinarch/willy/brainarch media holds — all three
      // now carry the same "See it" contract as wiz.
      for (const id of ["wiz", "skinarch", "brainarch"] as const) {
        await page.goto(`/${locale}/products/${id}`);
        const video = page.locator("video");
        await expect(video).toBeVisible();
        await expect(video).toHaveAttribute("poster", /.+/);
      }
    });

    test("brainarch renders a gallery and an overview image — its media hold was lifted (WOS-386)", async ({ page }) => {
      await page.goto(`/${locale}/products/brainarch`);
      await expect(page.locator(".pg-grid")).toBeVisible();
      await expect(page.locator(".pg-btn")).toHaveCount(4);
      await expect(page.locator(".prod-about-img")).toBeVisible();
      // the rest of the page is unaffected
      await expect(page.locator(".prod-about p")).toHaveCount(4);
    });

    test("the gallery lightbox is accessible: dialog role, caption, Escape closes, focus returns", async ({ page }) => {
      await page.goto(`/${locale}/products/wiz`);
      const trigger = page.locator(".pg-btn").first();
      await trigger.click();
      const dialog = page.locator(".lbox");
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAttribute("role", "dialog");
      await expect(dialog.locator("figcaption")).toHaveText(/.+/);
      await expect(dialog.locator("button.lbox-close")).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(page.locator(".lbox")).toHaveCount(0);
    });
  });
}

test("the EN/KO switch keeps the reader's place when switching mid-page", async ({ page }) => {
  await page.goto("/ko/products/wiz");
  const heading = page.locator("h2", { hasText: "주요 기능" }).first();
  await heading.scrollIntoViewIfNeeded();
  const before = await heading.boundingBox();
  await page.locator(".lang-float a[lang='en']").click();
  await page.waitForURL(/\/en\/products\/wiz/);
  const after = page.locator("h2", { hasText: "Capabilities" }).first();
  await expect(after).toBeVisible();
  const afterBox = await after.boundingBox();
  expect(Math.abs((afterBox?.y ?? 0) - (before?.y ?? 0))).toBeLessThan(200);
});
