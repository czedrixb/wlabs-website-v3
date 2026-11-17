import crypto from "node:crypto";
import { test, expect } from "@playwright/test";

// WOS-382: the post-deploy live cross-check that the real Vercel-default
// favicon.ico is actually gone from the deployed site — same shape as
// e2e/wos374-wlabs-live.spec.ts (its own unauthenticated Playwright project,
// skipped without E2E_BASE_URL), run explicitly once this branch is
// deployed to wlabs.space.
//
// Run with:
//   E2E_BASE_URL=https://wlabs.space pnpm exec playwright test \
//     e2e/wos382-live.spec.ts --project=wos382
test.skip(!process.env.E2E_BASE_URL, "WOS-382 live favicon check only runs against a live E2E_BASE_URL");

const VERCEL_DEFAULT_ICO_MD5 = "c30c7d42707a47a3f4591831641e50dc";

function md5(buf: Buffer): string {
  return crypto.createHash("md5").update(buf).digest("hex");
}

test.describe("WOS-382 live: wlabs.space serves the real W Labs favicon", () => {
  test("/favicon.ico and the brand .ico are not the Vercel default", async ({ playwright, baseURL }) => {
    const request = await playwright.request.newContext();
    for (const path of ["/favicon.ico", "/site/brand/wlabs/favicon.ico"]) {
      const res = await request.get(`${baseURL}${path}`);
      expect(res.ok(), path).toBeTruthy();
      expect(res.headers()["content-type"], path).toContain("image/x-icon");
      expect(md5(await res.body()), `${path} body`).not.toBe(VERCEL_DEFAULT_ICO_MD5);
    }
    await request.dispose();
  });

  test("the apple-touch-icon and manifest are live", async ({ playwright, baseURL }) => {
    const request = await playwright.request.newContext();
    for (const path of [
      "/site/brand/wlabs/apple-touch-icon.png",
      "/site/brand/wlabs/icon-192.png",
      "/site/brand/wlabs/icon-512.png",
      "/site/brand/wlabs/manifest.webmanifest",
    ]) {
      const res = await request.get(`${baseURL}${path}`);
      expect(res.ok(), path).toBeTruthy();
    }
    await request.dispose();
  });
});
