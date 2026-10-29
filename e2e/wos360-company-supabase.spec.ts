import sharp from "sharp";
import { test, expect } from "@playwright/test";

// WOS-360: verifies the cutover from the shared verification Supabase
// project to the company-owned one (new DB + a real company AWS S3 bucket,
// "wsoft-bucket", prefixed "wsoftblog-media/" — see src/payload.config.ts).
// Same shape as wos356-wsoft-space.spec.ts (its own unauthenticated
// Playwright project, skipped without E2E_BASE_URL) — but scoped to exactly
// what this switch could break: the cloned DB/users, and media that now
// lives in a bucket shared with another, unrelated project.
//
// Run with:
//   SEED_ADMIN_EMAIL=<prod admin> SEED_ADMIN_PASSWORD=<prod password> \
//   E2E_BASE_URL=https://wsoft.space pnpm exec playwright test \
//     e2e/wos360-company-supabase.spec.ts --project=wos360
test.skip(!process.env.E2E_BASE_URL, "WOS-360 company-Supabase check only runs against a live E2E_BASE_URL");

const BASE_URL = process.env.E2E_BASE_URL!;
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || "admin@wsoftlabs.dev";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || "changeme-admin-123";

test.describe("WOS-360 company Supabase + S3 cutover", () => {
  test("an existing post renders with its banner image from the new bucket", async ({ page }) => {
    const res = await page.request.get(`${BASE_URL}/api/getPosts`);
    expect(res.ok()).toBeTruthy();
    const posts = (await res.json()) as Array<{ slug: string; banner_url?: string }>;
    const withBanner = posts.find((p) => p.banner_url);
    test.skip(!withBanner, "no published post has a banner image yet");

    await page.goto(`/ko/${withBanner!.slug}`);
    const bannerImg = page.locator("img").first();
    await expect(bannerImg).toBeVisible();

    // The banner's own bytes, not just that the <img> tag exists — proves
    // the cloned media row's (unprefixed, pre-WOS-360) filename still
    // resolves to a real object, i.e. the bucket copy actually worked and
    // nothing in the DB needed rewriting to match it.
    const imgRes = await page.request.get(withBanner!.banner_url!);
    expect(imgRes.ok()).toBeTruthy();
    expect(Number(imgRes.headers()["content-length"] ?? 0)).toBeGreaterThan(0);
  });

  test("a fresh upload lands under the wsoftblog-media/ prefix and round-trips", async ({ page }) => {
    const api = page.context().request;
    const origin = { Origin: BASE_URL };
    const alt = `wos-360 업로드 확인 ${Date.now()}`;
    // A real 2000x1200 source, not a 1x1 fixture, so Payload actually
    // generates both imageSizes (thumbnail 400x300, banner 1600x900) —
    // exercising three separate putObject calls against the shared bucket,
    // all under the new prefix.
    const png = await sharp({
      create: { width: 2000, height: 1200, channels: 3, background: { r: 60, g: 160, b: 110 } },
    })
      .png()
      .toBuffer();

    const res = await api.post("/api/media?depth=0&fallback-locale=null", {
      headers: origin,
      multipart: {
        file: { name: "wos-360.png", mimeType: "image/png", buffer: png },
        _payload: JSON.stringify({ alt }),
      },
    });
    expect(res.status(), await res.text()).toBe(201);
    const doc = (await res.json()).doc;

    try {
      expect(doc.prefix).toBe("wsoftblog-media");
      expect(doc.filename).toBeTruthy();
      expect(doc.sizes?.thumbnail?.filename).toBeTruthy();
      expect(doc.sizes?.banner?.filename).toBeTruthy();

      for (const filename of [doc.filename, doc.sizes.thumbnail.filename, doc.sizes.banner.filename]) {
        const file = await api.get(`/api/media/file/${encodeURIComponent(filename)}`);
        expect(file.status(), `GET /api/media/file/${filename}`).toBe(200);
        expect(Number(file.headers()["content-length"] ?? 0)).toBeGreaterThan(0);
      }
    } finally {
      await api.delete(`/api/media/${doc.id}`, { headers: origin });
    }
  });

  test("admin login + a post save/delete succeed with no CSRF 403", async ({ page }) => {
    // Proves the cloned `users` rows and the unchanged PAYLOAD_SECRET still
    // agree on a valid auth cookie/JWT against the new database.
    const loginRes = await page.request.post(`${BASE_URL}/api/users/login`, {
      headers: { Origin: BASE_URL },
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    expect(loginRes.ok(), await loginRes.text()).toBeTruthy();
    const { token } = (await loginRes.json()) as { token: string };
    expect(token).toBeTruthy();

    const authHeaders = { Authorization: `JWT ${token}`, Origin: BASE_URL };
    const slug = `wos-360-cutover-check-${Date.now()}`;

    const createRes = await page.request.post(`${BASE_URL}/api/posts`, {
      headers: authHeaders,
      data: { title: "WOS-360 cutover check — safe to delete", slug, _status: "draft" },
    });
    expect(createRes.status(), await createRes.text()).toBe(201);
    const created = (await createRes.json()) as { doc: { id: number } };

    const deleteRes = await page.request.delete(`${BASE_URL}/api/posts/${created.doc.id}`, {
      headers: authHeaders,
    });
    expect(deleteRes.status(), await deleteRes.text()).toBe(200);
  });
});
