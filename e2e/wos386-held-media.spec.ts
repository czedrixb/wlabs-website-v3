import { test, expect } from "@playwright/test";
import { PRODUCTS } from "../src/lib/site/content";

// WOS-386: lifts the three WOS-383 media holds (content.wos383.ts's HELD map)
// now that AB-369 (UNDULIX film), MVP-683 (Willy film) and BA-6 (BrainArch
// video + stills) have all cleared. Scope here is the released media only —
// UNDULIX and Willy's "See it" section, plus BrainArch's Overview image,
// "See it" section and gallery. wos383-products-projects.spec.ts already
// covers the rest of each product page and was updated alongside this spec
// to assert the now-released state instead of the old hold.

const HELD_IDS = ["skinarch", "willy", "brainarch"] as const;

for (const locale of ["ko", "en"] as const) {
  const en = locale === "en";

  test.describe(`${locale}: released product media (WOS-386)`, () => {
    for (const id of HELD_IDS) {
      test(`${id} renders its film with a working poster and video source`, async ({ page, request, baseURL }) => {
        const product = PRODUCTS[id];
        await page.goto(`/${locale}/products/${id}`);

        const video = page.locator(".pg-video video");
        await expect(video).toBeVisible();
        const poster = await video.getAttribute("poster");
        expect(poster).toMatch(new RegExp(`/site/media/products/${id}/poster\\.webp$`));

        const source = page.locator(".pg-video source");
        const src = await source.getAttribute("src");
        expect(src).toMatch(new RegExp(`/site/media/products/${id}/video\\.mp4$`));

        await expect(page.locator(".pg-video figcaption")).toHaveText(en ? product.media.video!.label.en : product.media.video!.label.ko);

        // The real regression this guards against: a missing or truncated
        // binary wouldn't fail a DOM assertion, only a fetch of the file.
        for (const url of [poster, src]) {
          const res = await request.get(new URL(url!, baseURL).toString());
          expect(res.status()).toBe(200);
          expect(Number(res.headers()["content-length"] ?? "0")).toBeGreaterThan(0);
        }
      });
    }

    test("brainarch's Overview image renders", async ({ page, request, baseURL }) => {
      await page.goto(`/${locale}/products/brainarch`);
      const img = page.locator(".prod-about-img img");
      await expect(img).toBeVisible();
      const src = await img.getAttribute("src");
      // next/image rewrites the src through /_next/image?url=...; assert the
      // underlying file directly instead of the optimizer's own output.
      const res = await request.get(new URL("/site/media/products/brainarch/overview.webp", baseURL!).toString());
      expect(res.status()).toBe(200);
      expect(Number(res.headers()["content-length"] ?? "0")).toBeGreaterThan(0);
      expect(src).toBeTruthy();
    });

    for (const id of HELD_IDS) {
      test(`${id}'s gallery renders 4 captioned stills matching the product data`, async ({ page }) => {
        const product = PRODUCTS[id];
        await page.goto(`/${locale}/products/${id}`);

        const items = page.locator(".pg-grid .pg-item");
        await expect(items).toHaveCount(4);
        for (let i = 0; i < 4; i++) {
          const caption = en ? product.gallery[i].en : product.gallery[i].ko;
          await expect(items.nth(i).locator("figcaption")).toHaveText(caption);
        }
      });
    }

    test("brainarch's gallery lightbox is accessible: dialog role, caption, Escape closes, focus returns", async ({
      page,
    }) => {
      await page.goto(`/${locale}/products/brainarch`);
      const trigger = page.locator(".pg-btn").first();
      await trigger.click();
      const dialog = page.locator(".lbox");
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAttribute("role", "dialog");
      await expect(dialog.locator("figcaption")).toHaveText(/.+/);
      await expect(dialog.locator("button.lbox-close")).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(page.locator(".lbox")).toHaveCount(0);
      await expect(trigger).toBeFocused();
    });
  });
}
