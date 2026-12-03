import { test, expect } from "@playwright/test";

// WOS-389: ports WOS-388's design handoff onto the live /contact form —
// covers what had zero existing e2e coverage per the pre-implementation
// audit: the "기타/Other" default on all three resonance-finder sliders,
// the email-or-phone contact rule, the mailto:/tel: contact-details row,
// the slider-label wrap fallback, and the flat 16px card padding.
// contact-tuner.spec.ts (dial→service resolution, FLIP, Reset),
// contact-form.spec.ts/contact-sheet.spec.ts/contact-email.spec.ts (name/
// topic/consent validation, the sheet's own required-email rule, mail
// wiring) and wos387-contact-mobile.spec.ts (mobile chrome) are unchanged
// by this ticket and keep covering everything else — per the global
// testing policy's "focus only on the changes".

const REF_RE = /WL-\d{6}-[A-Z0-9]{4}/;

test.describe("WOS-389: sliders default to 기타/Other", () => {
  test("ko: all three rails open on 기타, Reset stays disabled, and the form still sends", async ({ page }) => {
    await page.goto("/ko/contact");

    for (const axis of ["building", "stage", "pace"]) {
      const rail = page.locator(`.sp-tuner-rail[data-sp-axis="${axis}"]`);
      await expect(rail.locator("input.sp-tuner-dial")).toHaveValue("0");
      await expect(rail.locator('button[data-sp-set="0"]')).toHaveAttribute("aria-pressed", "true");
      await expect(rail.locator(".sp-tuner-val")).toHaveText("기타");
    }
    // "Other" is still "nothing specified" — same idle state as before.
    await expect(page.locator("#sp-tuner-ro-wait")).toBeVisible();
    await expect(page.locator("#sp-tuner-reset")).toBeDisabled();
    await expect(page.locator("#sp-tuner-scope")).toHaveClass(/is-neutral/);

    const form = page.locator("#contact-form");
    await form.getByLabel("이름", { exact: true }).fill("테스트 사용자");
    await form.getByLabel("이메일", { exact: true }).fill(`wos389-${Date.now()}@example.com`);
    await page.locator("#c-topic").selectOption("general");
    await page.locator("#c-privacy").check();
    await form.getByRole("button", { name: "문의 보내기" }).click();
    await expect(form.locator(".form-status")).toContainText(REF_RE, { timeout: 15_000 });
  });

  test("en: the readout shows Other, not a blank/unset state", async ({ page }) => {
    await page.goto("/en/contact");
    const rail = page.locator('.sp-tuner-rail[data-sp-axis="building"]');
    await expect(rail.locator(".sp-tuner-val")).toHaveText("Other");
  });
});

test.describe("WOS-389: contact-details row", () => {
  for (const locale of ["ko", "en"] as const) {
    test(`${locale}: mailto and tel links render under the form heading`, async ({ page }) => {
      await page.goto(`/${locale}/contact`);
      const row = page.locator(".sp-tuner-form-head .sp-tuner-contact-row");
      await expect(row.locator('a[href="mailto:contact@wsoft.space"]')).toHaveText("contact@wsoft.space");
      await expect(row.locator('a[href="tel:+827074165937"]')).toHaveText("070-7416-5937");
    });
  }
});

test.describe("WOS-389: email-or-phone contact rule", () => {
  test("ko: no asterisk on the 이메일 label, the either-one note shows, blank submit marks both fields, typing in either clears it", async ({
    page,
  }) => {
    await page.goto("/ko/contact");
    const form = page.locator("#contact-form");

    await expect(form.locator('label[for="c-email"]')).toHaveText("이메일");
    await expect(form.getByText("Email or phone number: either one is enough.")).toBeVisible();

    await form.getByLabel("이름", { exact: true }).fill("테스트 사용자");
    await page.locator("#c-topic").selectOption("general");
    await page.locator("#c-privacy").check();
    await form.getByRole("button", { name: "문의 보내기" }).click();

    const emailField = page.locator(".field", { has: page.locator("#c-email") });
    const phoneField = page.locator(".field", { has: page.locator("#c-phone") });
    await expect(emailField).toHaveClass(/err/);
    await expect(phoneField).toHaveClass(/err/);
    await expect(form.getByText("Please enter a valid email or phone number.").first()).toBeVisible();

    await page.locator("#c-phone").fill("010-1234-5678");
    await expect(emailField).not.toHaveClass(/err/);
    await expect(phoneField).not.toHaveClass(/err/);
  });

  test("phone-only submission from the browser succeeds", async ({ page }) => {
    await page.goto("/ko/contact");
    const form = page.locator("#contact-form");
    await form.getByLabel("이름", { exact: true }).fill("테스트 사용자");
    await page.locator("#c-phone").fill("010-1234-5678");
    await page.locator("#c-topic").selectOption("general");
    await page.locator("#c-privacy").check();
    await form.getByRole("button", { name: "문의 보내기" }).click();
    await expect(form.locator(".form-status")).toContainText(REF_RE, { timeout: 15_000 });
  });

  test("API: phone-only contact-form submission is accepted", async ({ page }) => {
    const res = await page.context().request.post("/api/contact", {
      headers: { "x-forwarded-for": `10.97.1.${Date.now() % 250}` },
      data: {
        source: "contact-form",
        name: "Test",
        phone: "010-1234-5678",
        topic: "general",
        consentPrivacy: true,
        locale: "ko",
      },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.ref).toMatch(REF_RE);
  });

  test("API: email-only contact-form submission is still accepted", async ({ page }) => {
    const res = await page.context().request.post("/api/contact", {
      headers: { "x-forwarded-for": `10.97.2.${Date.now() % 250}` },
      data: {
        source: "contact-form",
        name: "Test",
        email: "wos389-api@example.com",
        topic: "general",
        consentPrivacy: true,
        locale: "ko",
      },
    });
    expect(res.status()).toBe(200);
  });

  test("API: both email and phone blank is rejected", async ({ page }) => {
    const res = await page.context().request.post("/api/contact", {
      headers: { "x-forwarded-for": `10.97.3.${Date.now() % 250}` },
      data: { source: "contact-form", name: "Test", topic: "general", consentPrivacy: true, locale: "ko" },
    });
    expect(res.status()).toBe(400);
  });

  test("API: a phone with fewer than 7 digits is rejected", async ({ page }) => {
    const res = await page.context().request.post("/api/contact", {
      headers: { "x-forwarded-for": `10.97.4.${Date.now() % 250}` },
      data: {
        source: "contact-form",
        name: "Test",
        phone: "12345",
        topic: "general",
        consentPrivacy: true,
        locale: "ko",
      },
    });
    expect(res.status()).toBe(400);
  });
});

test.describe("WOS-389: slider labels never break mid-word", () => {
  // Per the handoff's own spec: the row layout floors each column at its
  // longest word (word-break:keep-all) and falls back to a wrapping list
  // (fitLabels()) the instant any rail would overflow — so at every width,
  // in both locales, no rail should ever measure wider than its panel, and
  // the page should never scroll sideways. Checking that invariant directly
  // (rather than hard-coding which exact width flips to which mode) keeps
  // this independent of the test runner's font metrics.
  for (const width of [320, 375, 414, 480, 744, 1024, 1440]) {
    for (const locale of ["ko", "en"] as const) {
      test(`${width}px ${locale}: no rail overflows its panel, no horizontal scroll`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${locale}/contact`);

        const checkOverflow = () =>
          page.evaluate(() =>
            [...document.querySelectorAll<HTMLElement>(".sp-tuner-rail-labels")].some(
              (row) => row.scrollWidth > row.clientWidth + 0.5,
            ),
          );
        // Pre-hydration, the SSR markup renders row mode regardless of
        // width — fitLabels() only measures and (at a narrow width) flips
        // to the wrap fallback once React's mount effect runs. Poll past
        // that hydration window instead of reading the DOM the instant
        // `goto` resolves.
        await expect.poll(checkOverflow, { message: "a .sp-tuner-rail-labels row overflows its column" }).toBe(false);

        const scrolls = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        );
        expect(scrolls, "the page scrolls horizontally").toBe(false);
      });
    }
  }
});

test.describe("WOS-389: resonance-finder card padding is 16px at every width", () => {
  for (const width of [375, 1440]) {
    test(`${width}px: #contact .sp-tuner padding is flat 16px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/ko/contact");
      await expect(page.locator("#contact .sp-tuner")).toHaveCSS("padding", "16px");
    });
  }
});
