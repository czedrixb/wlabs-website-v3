import { test, expect } from "@playwright/test";

// WOS-365: verifies the fix for the shared-bucket prefix fallback bug — WOS-360
// left pre-existing media rows' `prefix` column NULL, which
// @payloadcms/plugin-cloud-storage treats as "fall back to the collection's
// static prefix" rather than "no prefix" (see src/payload.config.ts and
// e2e/wos365-prefix-fallback.spec.ts for the library behavior itself). That
// 404d the one published post's banner image on wsoft.space. Same shape as
// e2e/wos360-company-supabase.spec.ts — its own unauthenticated Playwright
// project, only runs against a live E2E_BASE_URL.
//
// Run with:
//   E2E_BASE_URL=https://wsoft.space pnpm exec playwright test \
//     e2e/wos365-media-prefix.spec.ts --project=wos365
test.skip(!process.env.E2E_BASE_URL, "WOS-365 media-prefix check only runs against a live E2E_BASE_URL");

const BASE_URL = process.env.E2E_BASE_URL!;

test.describe("WOS-365 media-prefix backfill", () => {
  test("every media doc has a non-null prefix and its files all serve", async ({ page }) => {
    const res = await page.request.get(`${BASE_URL}/api/media?limit=100&depth=0`);
    expect(res.ok()).toBeTruthy();
    const { docs } = (await res.json()) as {
      docs: Array<{ id: number; prefix: string | null; filename?: string; sizes?: Record<string, { filename?: string }> }>;
    };
    test.skip(docs.length === 0, "no media docs exist yet");

    for (const doc of docs) {
      // The migration backfills every pre-existing row to "wsoftblog-media" —
      // a surviving NULL means the migration hasn't run against this project.
      expect(doc.prefix, `media id=${doc.id} still has a NULL prefix`).toBe("wsoftblog-media");

      const filenames = [doc.filename, ...Object.values(doc.sizes ?? {}).map((s) => s.filename)].filter(
        (f): f is string => Boolean(f),
      );
      for (const filename of filenames) {
        const fileRes = await page.request.get(`${BASE_URL}/api/media/file/${encodeURIComponent(filename)}`);
        expect(fileRes.status(), `GET /api/media/file/${filename}`).toBe(200);
        expect(fileRes.headers()["content-type"] ?? "").toMatch(/^image\//);
        expect(Number(fileRes.headers()["content-length"] ?? 0)).toBeGreaterThan(0);
      }
    }
  });

  test("the published post's banner renders and its image actually serves", async ({ page }) => {
    const res = await page.request.get(`${BASE_URL}/api/getPosts`);
    expect(res.ok()).toBeTruthy();
    const posts = (await res.json()) as Array<{ slug: string; banner_url?: string }>;
    const withBanner = posts.find((p) => p.banner_url);
    test.skip(!withBanner, "no published post has a banner image yet");

    await page.goto(`/ko/insights/${withBanner!.slug}`);

    // Same assertion shape as e2e/banner-image.spec.ts: the hero's CSS
    // background-image (.ins-hero.has-shot > .ins-shot), not just that an
    // <img> tag exists on the page — a broken background still "renders".
    const hero = page.locator(".ins-hero.has-shot");
    await expect(hero).toBeVisible();
    const shotUrl = await hero.locator(".ins-shot").evaluate((el) => {
      const m = /url\("?([^")]+)"?\)/.exec(getComputedStyle(el).backgroundImage);
      return m ? m[1] : null;
    });
    expect(shotUrl, "hero .ins-shot has no background-image URL").toBeTruthy();

    const imgRes = await page.request.get(shotUrl!);
    expect(imgRes.ok(), `GET ${shotUrl}`).toBeTruthy();
    expect(imgRes.headers()["content-type"] ?? "").toMatch(/^image\//);
    expect(Number(imgRes.headers()["content-length"] ?? 0)).toBeGreaterThan(0);
  });
});
