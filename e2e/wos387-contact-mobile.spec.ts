import { test, expect, type Page } from "@playwright/test";

// WOS-387: on mobile the floating EN/KO toggle sat on the contact form's
// email input and the tab bar pill covered the next field's label. Three
// fixes, all gated to <744px (per the global testing policy's "focus only
// on the changes", this covers just that chrome-vs-form behavior):
//   1. the under-measured bottom reserve — --tabbar corrected to the pill's
//      real 70px footprint, main reserves nav + toggle, and html gets
//      scroll-padding-bottom so focus auto-scroll clears the bars;
//   2. the toggle yields (is-shy) while a page form is on screen
//      (LangToggle's IntersectionObserver);
//   3. both bars yield (body.is-typing, KeyboardChrome) while a text
//      control under <main> is focused — the keyboard-open case.
//
// Queries are scoped to #contact-form where fields are named: the
// page-level contact sheet duplicates them (same reason as
// contact-form.spec.ts).

const MOBILE = { width: 390, height: 844 };

// scroll-padding only applies to the browser's own scroll alignment, so the
// assertions scroll the way a focus would: scrollIntoView with block:"end".
// behavior:"instant" overrides html{scroll-behavior:smooth} — a mid-animation
// boundingBox read is exactly the flake this avoids.
async function scrollToEnd(page: Page, selector: string) {
  await page
    .locator(selector)
    .evaluate((el) => el.scrollIntoView({ block: "end", behavior: "instant" as ScrollBehavior }));
}

test.describe("WOS-387 mobile: fixed chrome yields to the contact form", () => {
  test.use({ viewport: MOBILE });

  for (const locale of ["ko", "en"] as const) {
    test(`${locale}: reserve + scroll-padding let every field clear the tab bar`, async ({ page }) => {
      await page.goto(`/${locale}/contact`);

      // The corrected reserve: --tabbar 70px + 52px toggle allowance, and
      // 70px + 64px of scroll padding (safe-area insets are 0 headless).
      await expect(page.locator("main")).toHaveCSS("padding-bottom", "122px");
      await expect(page.locator("html")).toHaveCSS("scroll-padding-bottom", "134px");

      const tabbar = page.locator(".tabbar");
      for (const sel of ["#c-email", "#c-phone", "#c-topic", "#contact-form .btn-full"]) {
        await scrollToEnd(page, sel);
        const field = await page.locator(sel).boundingBox();
        const bar = await tabbar.boundingBox();
        expect(field, `${sel} has a box`).toBeTruthy();
        expect(bar, ".tabbar has a box").toBeTruthy();
        expect(field!.y + field!.height, `${sel} sits fully above the tab bar`).toBeLessThanOrEqual(bar!.y);
      }
    });

    test(`${locale}: toggle hides while the form is on screen, shows on a formless page`, async ({ page }) => {
      await page.goto(`/${locale}/contact`);
      await scrollToEnd(page, "#c-email");
      await expect(page.locator(".lang-float")).toBeHidden();

      await page.goto(`/${locale}/work`);
      await expect(page.locator(".lang-float")).toBeVisible();
    });
  }

  test("typing hides both bars and the focused field stays in the viewport", async ({ page }) => {
    await page.goto("/ko/contact");

    await page.locator("#c-email").click();
    await expect(page.locator("body")).toHaveClass(/is-typing/);
    await expect(page.locator(".tabbar")).toBeHidden();
    await expect(page.locator(".lang-float")).toBeHidden();

    // Field→field hop: the 150ms focusout hold keeps the bars down.
    await page.keyboard.press("Tab");
    await expect(page.locator("#c-phone")).toBeFocused();
    await expect(page.locator(".tabbar")).toBeHidden();
    // toBeInViewport retries, so it also rides out the smooth focus-scroll
    // (html{scroll-behavior:smooth}) instead of reading a mid-flight box.
    await expect(page.locator("#c-phone")).toBeInViewport({ ratio: 1 });

    // Blur restores the chrome (toBeVisible auto-waits past the hold).
    await page.locator("h1").first().click();
    await expect(page.locator(".tabbar")).toBeVisible();
    await expect(page.locator("body")).not.toHaveClass(/is-typing/);
  });

  test("invalid submit: the programmatically-focused field is visible, not under the bars", async ({ page }) => {
    await page.goto("/ko/contact");
    await page.locator("#c-privacy").check();
    await page.locator("#contact-form").getByRole("button", { name: "문의 보내기" }).click();

    // useInquirySubmit focuses the first invalid field (#c-name); the
    // focusin must count as typing and the field must land in-viewport.
    // toBeInViewport retries, riding out the smooth focus-scroll from the
    // bottom of the form up to the name field.
    await expect(page.locator("#c-name")).toBeFocused();
    await expect(page.locator("body")).toHaveClass(/is-typing/);
    await expect(page.locator("#c-name")).toBeInViewport({ ratio: 1 });
  });
});

test.describe("WOS-387 desktop: unchanged", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("toggle stays visible with the form in view and a field focused", async ({ page }) => {
    await page.goto("/ko/contact");
    await page.locator("#c-email").scrollIntoViewIfNeeded();
    await page.locator("#c-email").click();
    // is-shy and is-typing are both set on desktop too — the CSS that acts
    // on them is mobile-only, which is exactly what this asserts.
    await expect(page.locator(".lang-float")).toBeVisible();
  });
});
