import { test, expect } from "@playwright/test";

// WOS-362: "/" used to hard-redirect to /ko unconditionally (next.config.ts).
// It now negotiates Korean vs. English from the Accept-Language header via
// src/proxy.ts + negotiateLocale() (src/lib/locale.ts), with an explicit
// toggle choice remembered in a cookie (written by LangToggle.tsx on click)
// taking precedence. Every other route is unaffected — src/proxy.ts's
// matcher is scoped to "/" only, and a /ko/... or /en/... URL always
// renders that locale regardless of the cookie (see locale-toggle.spec.ts).
//
// playwright.config.ts's global use.locale: "ko-KR" is what site-shell.spec.ts
// and wos337-deploy-smoke.spec.ts rely on for their own "/" -> /ko
// assertions — this file instead drives the `request` fixture directly with
// an explicit accept-language header per case, since that fixture ignores
// the context's `locale` option and lets every branch (English, q-value
// ordering, no header, cookie override) run without fighting that default.

test.describe("WOS-362: / negotiates locale from Accept-Language", () => {
  test("English browser redirects to /en", async ({ request }) => {
    const res = await request.get("/", {
      headers: { "accept-language": "en-US,en;q=0.9" },
      maxRedirects: 0,
    });
    expect(res.status()).toBe(307);
    expect(res.headers()["location"]).toMatch(/\/en$/);
  });

  test("Korean browser redirects to /ko", async ({ request }) => {
    const res = await request.get("/", {
      headers: { "accept-language": "ko-KR,ko;q=0.9" },
      maxRedirects: 0,
    });
    expect(res.status()).toBe(307);
    expect(res.headers()["location"]).toMatch(/\/ko$/);
  });

  test("a higher-q Korean entry wins even when listed second", async ({ request }) => {
    const res = await request.get("/", {
      headers: { "accept-language": "en-US;q=0.8,ko;q=0.9" },
      maxRedirects: 0,
    });
    expect(res.headers()["location"]).toMatch(/\/ko$/);
  });

  test("a non-Korean, non-English browser redirects to /en", async ({ request }) => {
    const res = await request.get("/", {
      headers: { "accept-language": "fr-FR,fr;q=0.9" },
      maxRedirects: 0,
    });
    expect(res.headers()["location"]).toMatch(/\/en$/);
  });

  test("no Accept-Language header (crawlers, curl, the deploy health check) redirects to /ko", async ({
    request,
  }) => {
    const res = await request.get("/", { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(res.headers()["location"]).toMatch(/\/ko$/);
  });

  test("the redirect response varies on Accept-Language and Cookie", async ({ request }) => {
    const res = await request.get("/", { maxRedirects: 0 });
    expect(res.headers()["vary"]).toMatch(/Accept-Language/);
    expect(res.headers()["vary"]).toMatch(/Cookie/);
  });
});

test.describe("WOS-362: a remembered toggle choice outranks the browser", () => {
  test("a ko cookie wins over an English browser", async ({ request }) => {
    const res = await request.get("/", {
      headers: { "accept-language": "en-US,en;q=0.9", cookie: "wsoft_locale=ko" },
      maxRedirects: 0,
    });
    expect(res.headers()["location"]).toMatch(/\/ko$/);
  });

  test("an en cookie wins over a Korean browser", async ({ request }) => {
    const res = await request.get("/", {
      headers: { "accept-language": "ko-KR,ko;q=0.9", cookie: "wsoft_locale=en" },
      maxRedirects: 0,
    });
    expect(res.headers()["location"]).toMatch(/\/en$/);
  });

  test("a garbage cookie is ignored, falling back to Accept-Language negotiation", async ({ request }) => {
    const res = await request.get("/", {
      headers: { "accept-language": "en-US,en;q=0.9", cookie: "wsoft_locale=fr" },
      maxRedirects: 0,
    });
    // Falls through to negotiation (-> /en here), not a /fr 404 — the cookie
    // value only ever reaches isSupportedLocale(), never the URL directly.
    expect(res.headers()["location"]).toMatch(/\/en$/);
  });
});

test.describe("WOS-362: unaffected by the new proxy", () => {
  test("/ko/work/services and /en/work/services still resolve regardless of Accept-Language", async ({
    request,
  }) => {
    const ko = await request.get("/ko/work/services", { headers: { "accept-language": "en-US" } });
    const en = await request.get("/en/work/services", { headers: { "accept-language": "ko-KR" } });
    expect(ko.status()).toBe(200);
    expect(en.status()).toBe(200);
  });

  test("an unknown locale segment still 404s", async ({ request }) => {
    const res = await request.get("/fr");
    expect(res.status()).toBe(404);
  });
});

test.describe("WOS-362: toggle click round-trip (browser)", () => {
  test.use({ locale: "en-US" });

  test("switching to Korean is remembered on the next visit to /", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/en$/);

    await page.locator(".lang-float a[lang='ko']").click();
    await expect(page).toHaveURL(/\/ko$/);

    // The cookie written on click now outranks the en-US browser locale.
    await page.goto("/");
    await expect(page).toHaveURL(/\/ko$/);
  });
});
