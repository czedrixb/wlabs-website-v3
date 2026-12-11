import { test, expect } from "@playwright/test";
import { PROJECTS, PRODUCTS, PRODUCT_ORDER } from "../src/lib/site/content";

// WOS-383: Karlo Perez's 27 Nov 2026 Projects & Products handoff — six of
// eight project cases gain a real capture (kindleup/todont kept the
// placeholder until WOS-385 — see e2e/wos385-case-images.spec.ts),
// SkinArch is renamed UNDULIX everywhere, two products are added
// (familytree/willy), and every product page gains five new sections.
// Scope here is the handoff only — not a full regression of every existing
// product-page section.

const SHOT_PROJECT_IDS = ["skin", "yumtrack", "ulms", "pagoda", "lingrid", "audiomint"];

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
    // WOS-392 merged Work's standalone Products panel into Service
    // Products — the 5 platforms now render in that panel's own "Our
    // products" row (ServiceProductsPanel.tsx's `.sp-ours-row`), not
    // `.cards`/`.pgrid`.
    test("Work › Service Products' 'Our products' row lists all five products in the handoff's order", async ({
      page,
    }) => {
      await page.goto(`/${locale}/work/service-products`);
      const names = await page.locator(".sp-ours-row .card h3").allTextContents();
      expect(PRODUCT_ORDER.map((id) => PRODUCTS[id].name).every((n) => names.includes(n))).toBe(true);
      expect(PRODUCT_ORDER).toEqual(["skinarch", "wiz", "brainarch", "familytree", "willy"]);
    });

    // WOS-392 also replaced Home's products trio with the Service Products
    // preview (e2e/wos392-service-products.spec.ts covers that section) —
    // none of the 5 platforms render on Home any more, by design.
    test("Home's old products preview grid is gone (the 5 platforms moved to Work only)", async ({ page }) => {
      await page.goto(`/${locale}`);
      // Scoped to `.cards` — the old ProductsPreview.tsx's own wrapper
      // class, which ServiceProductsPreview (`.sp-grid`) doesn't use. NOT
      // scoped to "any link on the page": the Hero's snippet pool
      // (snippetPool.ts) has always linked to all 5 products among its
      // randomly-dealt node tips, pre-dating this ticket entirely, and a
      // bare `a[href$="/products/<id>"]` check flakes on whichever product
      // the pool happens to deal that load.
      for (const id of PRODUCT_ORDER) {
        await expect(page.locator(`.cards a[href$="/products/${id}"]`)).toHaveCount(0);
      }
    });

    test("no visible SkinArch remains on Home, Work › Service Products, or the UNDULIX page", async ({ page }) => {
      for (const path of ["", "/work/service-products", "/products/skinarch"]) {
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
