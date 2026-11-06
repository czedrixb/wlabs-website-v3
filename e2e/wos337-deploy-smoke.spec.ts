import { test, expect } from "@playwright/test";
import path from "path";

// WOS-337: a redeploy-verification smoke check against the real deployed
// URL (Vercel), not the local webServer-managed instance every other spec
// in this directory runs against. Deliberately unauthenticated (its own
// "smoke" Playwright project, see playwright.config.ts) — a deploy smoke
// check shouldn't depend on auth.setup.ts succeeding first, and it has no
// opinion on which admin credentials the deployed env was seeded with.
//
// Run with: E2E_BASE_URL=https://<deployed-url> pnpm exec playwright test \
//   e2e/wos337-deploy-smoke.spec.ts --project=smoke
//
// Skips entirely without E2E_BASE_URL so it never runs as part of the
// regular local/CI suite (which has no live Supabase/Gmail config to hit).
test.skip(!process.env.E2E_BASE_URL, "WOS-337 deploy smoke check only runs against a live E2E_BASE_URL");

const SCREENSHOT_DIR = process.env.E2E_SCREENSHOT_DIR || "e2e/screenshots";
const REF_RE = /WL-\d{6}-[A-Z0-9]{4}/;

test.describe("WOS-337 deploy smoke", () => {
  test("/ redirects to /ko and the home hero renders", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/ko$/);
    await expect(page.getByRole("heading", { name: "복잡한 문제를" })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "wos337-home.png"), fullPage: false });
  });

  // WOS-373: public/ assets 404'd in production for an entire release while
  // every page still rendered and /_next/static/** kept returning 200 — the
  // deploy staged public/ one level too deep (see bitbucket-pipelines.yml's
  // own comment). Nothing caught it: the local suite serves public/ straight
  // off the repo, so it only ever breaks on a real deploy. These are the
  // cheapest possible canaries for that whole tree.
  test("public/ static assets are actually served", async ({ request }) => {
    for (const asset of [
      "/site/logo/land-dark.svg",
      "/site/img/duns-badge.png",
      "/site/img/science-exchange-badge.png",
      "/favicon.ico",
    ]) {
      const res = await request.get(asset);
      expect(res.status(), `${asset} should be served from public/`).toBe(200);
    }
  });

  test("next/image can optimize a public/ asset", async ({ request }) => {
    // 400 here means the optimizer could not fetch the underlying file —
    // the downstream symptom of the same staging bug.
    const res = await request.get("/_next/image?url=%2Fsite%2Fimg%2Fduns-badge.png&w=256&q=75");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toMatch(/^image\//);
  });

  test("/ko/company/insights lists posts from the DB", async ({ page }) => {
    await page.goto("/ko/company/insights");
    await expect(page.locator(".insights-item").first()).toBeVisible();
    // WOS-342: posts carry the same taxonomy as the six static articles —
    // a DB-backed card is any card that isn't one of the ins-N statics.
    const postItems = page.locator('.insights-item:not([id^="ins-"])');
    expect(await postItems.count()).toBeGreaterThan(0);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "wos337-insights.png"), fullPage: false });
  });

  test("a post detail page renders its content", async ({ page }) => {
    await page.goto("/ko/company/insights");
    const firstPost = page.locator('.insights-item:not([id^="ins-"])').first();
    await firstPost.getByRole("link").click();
    await expect(page.locator("article.post-body")).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "wos337-post-detail.png"), fullPage: false });
  });

  test("/ko/contact renders and a live submission sends mail", async ({ page }) => {
    await page.goto("/ko/contact");
    await expect(page.getByRole("heading", { name: "어떤 문제를 풀고 싶으신가요?" })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "wos337-contact.png"), fullPage: false });

    // Deliberately a real, non-reserved address — contact-email.spec.ts
    // covers the @example.com "skipped" path already; this is the one place
    // that exercises the "sent" branch of sendInquiryMail end to end against
    // the live Gmail env vars (GMAIL_USER/GMAIL_APP_PASSWORD/
    // CONTACT_RECIPIENT_EMAIL), which the local/CI suite never configures.
    const res = await page.context().request.post("/api/contact", {
      headers: { Origin: process.env.E2E_BASE_URL! },
      data: {
        source: "contact-form",
        name: "WOS-337 Deploy Smoke Test",
        email: process.env.CONTACT_RECIPIENT_EMAIL || "czedrix@wsoft.space",
        topic: "general",
        message: "WOS-337 redeploy verification — ignore, no reply needed.",
        consentPrivacy: true,
        locale: "ko",
      },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.ref).toMatch(REF_RE);
    expect(body.mail).toBe("sent");
  });

  test("/admin serves the login screen", async ({ page }) => {
    await page.goto("/admin/login");
    await expect(page.locator("#field-email")).toBeVisible();
    await expect(page.locator("#field-password")).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "wos337-admin-login.png"), fullPage: false });
  });
});
