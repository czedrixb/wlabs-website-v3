import { test, expect } from "@playwright/test";
import { PROJECTS } from "../src/lib/site/content";

// WOS-358: YumTrack is the first project case to carry a real capture
// (Project.shot, content.ts) instead of the procedural ProjectArt SVG / the
// dashed .pvis-ph grid placeholder. Both surfaces — the /work/cases card
// and the /projects/yumtrack detail hero — pick it up; every other case is
// asserted to still render exactly as before (skin, used here, has no shot).

const yumtrack = PROJECTS.find((p) => p.id === "yumtrack")!;
const skin = PROJECTS.find((p) => p.id === "skin")!;

for (const locale of ["ko", "en"] as const) {
  test(`${locale}: the yumtrack card shows a real image, not the placeholder`, async ({ page }) => {
    await page.goto(`/${locale}/work/cases`);
    const card = page.locator(".pgrid .pcard", { hasText: locale === "en" ? yumtrack.title.en : yumtrack.title.ko });
    await expect(card.locator(".pvis-ph")).toHaveCount(0);
    const img = card.locator(".pvis img");
    await expect(img).toBeVisible();
    await expect(img).toHaveAttribute("src", /yumtrack\.webp/);
  });

  test(`${locale}: the yumtrack detail hero renders the capture, not the SVG art`, async ({ page }) => {
    const res = await page.goto(`/${locale}/projects/yumtrack`);
    expect(res?.status()).toBe(200);
    const head = page.locator(".prod-head");
    await expect(head.locator("svg")).toHaveCount(0);
    const img = head.locator("img");
    await expect(img).toBeVisible();
    await expect(img).toHaveAttribute("src", /yumtrack\.webp/);
    const box = await img.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(0);
  });

  test(`${locale}: the hero image is a zoom trigger, not a plain decorative image`, async ({ page }) => {
    await page.goto(`/${locale}/projects/yumtrack`);
    const trigger = page.locator("button.prod-visual-trigger");
    await expect(trigger).toBeVisible();
    await expect(trigger).not.toHaveAttribute("aria-hidden", "true");
    await expect(trigger).toHaveAttribute("aria-label", /.+/);
  });

  test(`${locale}: clicking the hero opens a lightbox with the full image, Escape closes it`, async ({ page }) => {
    await page.goto(`/${locale}/projects/yumtrack`);
    const yumtrackTitle = locale === "en" ? yumtrack.title.en : yumtrack.title.ko;

    await expect(page.locator(".lbox")).toHaveCount(0);
    await page.locator("button.prod-visual-trigger").click();

    const dialog = page.locator(".lbox");
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("role", "dialog");
    await expect(dialog.locator("img")).toHaveAttribute("src", /yumtrack\.webp/);
    await expect(dialog.locator("figcaption")).toHaveText(yumtrackTitle);
    await expect(dialog.locator("button.lbox-close")).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(page.locator(".lbox")).toHaveCount(0);
  });

  test(`${locale}: the close button and a backdrop click both dismiss the lightbox`, async ({ page }) => {
    await page.goto(`/${locale}/projects/yumtrack`);

    await page.locator("button.prod-visual-trigger").click();
    await page.locator("button.lbox-close").click();
    await expect(page.locator(".lbox")).toHaveCount(0);

    await page.locator("button.prod-visual-trigger").click();
    await expect(page.locator(".lbox")).toBeVisible();
    // click the dialog's own backdrop, not the figure/image inside it
    await page.locator(".lbox").click({ position: { x: 5, y: 5 } });
    await expect(page.locator(".lbox")).toHaveCount(0);
  });

  test(`${locale}: an untouched case (skin) keeps its placeholder card and SVG hero`, async ({ page }) => {
    await page.goto(`/${locale}/work/cases`);
    const card = page.locator(".pgrid .pcard", { hasText: locale === "en" ? skin.title.en : skin.title.ko });
    await expect(card.locator(".pvis-ph")).toHaveCount(1);
    await expect(card.locator(".pvis img")).toHaveCount(0);

    await page.goto(`/${locale}/projects/skin`);
    const head = page.locator(".prod-head");
    await expect(head.locator("svg")).toHaveCount(1);
    await expect(head.locator("img")).toHaveCount(0);
    await expect(head.locator("button.prod-visual-trigger")).toHaveCount(0);
  });

  test(`${locale}: the /work/cases grid card stays a plain, non-interactive thumbnail`, async ({ page }) => {
    await page.goto(`/${locale}/work/cases`);
    const card = page.locator(".pgrid .pcard", { hasText: locale === "en" ? yumtrack.title.en : yumtrack.title.ko });
    await expect(card.locator(".pvis button")).toHaveCount(0);
    await expect(card.locator("button.prod-visual-trigger")).toHaveCount(0);
  });
}

test("the derived asset itself resolves", async ({ page }) => {
  const res = await page.goto("/site/img/cases/yumtrack.webp");
  expect(res?.status()).toBe(200);
});
