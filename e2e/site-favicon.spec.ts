import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test, expect } from "@playwright/test";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// The site favicon was originally src/app/icon.svg (Next.js file-convention
// icon) — a placeholder "W" zigzag mark, then swapped for the exact favicon
// used by the v3 design reference (D:\Submit\wlabs-website-v3\site\index.html),
// a detailed W wordmark, light/dark aware via prefers-color-scheme, no
// background. This test pins the file content so it can't silently drift
// back to the placeholder.
//
// WOS-366: moved to public/site/brand/wlabs/icon.svg (byte-identical) —
// Next always force-prepends an app-dir favicon.ico ahead of anything set
// via generateMetadata's `icons`, so a per-brand icon can't live under
// src/app/ any more (see (site)/layout.tsx's generateMetadata). This test
// now reads the W Labs brand's icon directly from its new location.
const ICON_PATH = path.resolve(__dirname, "../public/site/brand/wlabs/icon.svg");

test.describe("site favicon matches the v3 design reference mark", () => {
  test("icon.svg is the reference W mark, not the placeholder", () => {
    const svg = fs.readFileSync(ICON_PATH, "utf-8");
    expect(svg).toContain('viewBox="0 0 224 118"');
    expect(svg).toContain("prefers-color-scheme:dark");
    expect(svg).toContain("M216.394 0C218.389 0.000146477 220.101 1.21651");
    expect(svg).not.toContain("M6 10 L11.5 23 L16 13 L20.5 23 L26 10");
  });

  test("renders without error at favicon scale", async ({ page }) => {
    const svgUrl = `file://${ICON_PATH.replace(/\\/g, "/")}`;
    const response = await page.goto(svgUrl);
    expect(response?.ok()).toBeTruthy();
    const img = page.locator("svg, img").first();
    await expect(img).toBeVisible();
  });

  test("visual before/after vs. the old placeholder mark", async ({ page }, testInfo) => {
    const oldSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="7" fill="#171717"/>
  <path d="M6 10 L11.5 23 L16 13 L20.5 23 L26 10" fill="none" stroke="#fafafa" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
    const newSvg = fs.readFileSync(ICON_PATH, "utf-8");
    const toDataUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

    await page.setViewportSize({ width: 760, height: 220 });
    await page.setContent(`<!doctype html>
<html><head><style>
  body { margin: 0; font-family: sans-serif; display: flex; }
  .panel { padding: 32px; display: flex; flex-direction: column; align-items: center; gap: 16px; width: 180px; }
  .light { background: #f5f5f5; color: #111; }
  .dark { background: #111; color: #f5f5f5; }
  .icon-box { width: 96px; height: 96px; display: flex; align-items: center; justify-content: center; background: #fff; border-radius: 8px; }
  .dark .icon-box { background: #000; }
  .icon-box img { max-width: 72%; max-height: 72%; }
  h3 { margin: 0; font-size: 13px; text-align: center; }
</style></head>
<body>
  <div class="panel light"><h3>OLD placeholder<br/>(light bg)</h3><div class="icon-box"><img src="${toDataUri(oldSvg)}" /></div></div>
  <div class="panel dark"><h3>OLD placeholder<br/>(dark bg)</h3><div class="icon-box"><img src="${toDataUri(oldSvg)}" /></div></div>
  <div class="panel light"><h3>NEW v3-reference mark<br/>(light bg)</h3><div class="icon-box"><img src="${toDataUri(newSvg)}" /></div></div>
  <div class="panel dark"><h3>NEW v3-reference mark<br/>(dark bg)</h3><div class="icon-box"><img src="${toDataUri(newSvg)}" /></div></div>
</body></html>`);

    await expect(page.locator("img")).toHaveCount(4);
    await page.screenshot({ path: testInfo.outputPath("favicon-compare.png") });
  });
});

// WOS-382: the SVG above (`rel="icon"`) was always correct — the bug was in
// the .ico, which Safari/iOS fall back to because they don't support SVG
// favicons at all. public/favicon.ico and public/site/brand/wlabs/favicon.ico
// were both byte-identical copies of the stock Vercel/create-next-app
// default (25,931 bytes, md5 c30c7d42707a47a3f4591831641e50dc — pinned below
// so it can't silently drift back). scripts/wos382-build-icons.mjs
// regenerates every file this block checks; rerun it if icon.svg changes.
const VERCEL_DEFAULT_ICO_MD5 = "c30c7d42707a47a3f4591831641e50dc";
const BRAND_ICO_PATH = path.resolve(__dirname, "../public/site/brand/wlabs/favicon.ico");
const ROOT_ICO_PATH = path.resolve(__dirname, "../public/favicon.ico");

function md5(buf: Buffer): string {
  return crypto.createHash("md5").update(buf).digest("hex");
}

// Minimal ICO parser — just enough to assert the frame count/sizes without
// pulling in an image-decoding dependency for a test.
function parseIco(buf: Buffer): { count: number; sizes: number[] } {
  expect(buf.readUInt16LE(0), "ICO reserved field").toBe(0);
  expect(buf.readUInt16LE(2), "ICO type field").toBe(1);
  const count = buf.readUInt16LE(4);
  const sizes: number[] = [];
  for (let i = 0; i < count; i++) {
    const entryOffset = 6 + i * 16;
    const w = buf[entryOffset] || 256;
    const dataOffset = buf.readUInt32LE(entryOffset + 12);
    const dataSize = buf.readUInt32LE(entryOffset + 8);
    expect(dataOffset + dataSize, `entry ${i} fits in the file`).toBeLessThanOrEqual(buf.length);
    expect(
      buf.subarray(dataOffset, dataOffset + 8).toString("hex"),
      `entry ${i} is a PNG payload`,
    ).toBe("89504e470d0a1a0a");
    sizes.push(w);
  }
  return { count, sizes };
}

test.describe("WOS-382: favicon.ico is the W Labs mark, not the Vercel default", () => {
  test("the committed .ico files are not the Vercel default", () => {
    const brandIco = fs.readFileSync(BRAND_ICO_PATH);
    const rootIco = fs.readFileSync(ROOT_ICO_PATH);
    expect(md5(brandIco)).not.toBe(VERCEL_DEFAULT_ICO_MD5);
    expect(md5(rootIco)).not.toBe(VERCEL_DEFAULT_ICO_MD5);
    // public/favicon.ico is the implicit path a browser hits when no <link>
    // applies (bookmarks/history) — it has to carry the same mark as the
    // brand's own shortcut icon, not just "something non-default".
    expect(md5(rootIco)).toBe(md5(brandIco));
  });

  test("the .ico container holds real 16/32/48 PNG frames", () => {
    const { count, sizes } = parseIco(fs.readFileSync(BRAND_ICO_PATH));
    expect(count).toBe(3);
    expect(sizes.sort((a, b) => a - b)).toEqual([16, 32, 48]);
  });

  test("the brand's apple-touch-icon and manifest assets exist", () => {
    const brandDir = path.resolve(__dirname, "../public/site/brand/wlabs");
    for (const file of ["apple-touch-icon.png", "icon-192.png", "icon-512.png", "manifest.webmanifest"]) {
      expect(fs.existsSync(path.join(brandDir, file)), `${file} should exist`).toBeTruthy();
    }
  });

  // WOS-382 round 2: the first fix invented a #0A0D2E rounded-square tile
  // behind the mark — not what the actual design reference
  // (wlabs-website-v3/site/index.html) uses. That reference declares only
  // the bare, transparent, theme-aware SVG mark; this asserts the generated
  // rasters stay transparent (no reintroduced tile) at their corner pixel,
  // which the mark never reaches since it's centered and letterboxed.
  test("the generated raster icons have no invented background tile", async () => {
    const sharp = (await import("sharp")).default;
    const brandDir = path.resolve(__dirname, "../public/site/brand/wlabs");
    const icoBuf = fs.readFileSync(BRAND_ICO_PATH);
    const { count } = parseIco(icoBuf);
    let frame16: Buffer | undefined;
    for (let i = 0; i < count; i++) {
      const entryOffset = 6 + i * 16;
      const w = icoBuf[entryOffset] || 256;
      if (w !== 16) continue;
      const dataOffset = icoBuf.readUInt32LE(entryOffset + 12);
      const dataSize = icoBuf.readUInt32LE(entryOffset + 8);
      frame16 = icoBuf.subarray(dataOffset, dataOffset + dataSize);
    }
    expect(frame16, "favicon.ico should contain a 16x16 frame").toBeTruthy();

    const icoCorner = await sharp(frame16!).ensureAlpha().raw().toBuffer();
    expect(icoCorner[3], "favicon.ico corner pixel should be fully transparent, not a tile").toBe(0);

    const appleCorner = await sharp(path.join(brandDir, "apple-touch-icon.png")).ensureAlpha().raw().toBuffer();
    expect(appleCorner[3], "apple-touch-icon.png corner pixel should be fully transparent, not a tile").toBe(0);
  });

  test("the running server serves the real icon, not the Vercel default", async ({ request }) => {
    for (const url of ["/favicon.ico", "/site/brand/wlabs/favicon.ico"]) {
      const res = await request.get(url);
      expect(res.status(), url).toBe(200);
      expect(res.headers()["content-type"], url).toContain("image/x-icon");
      expect(md5(await res.body()), `${url} body`).not.toBe(VERCEL_DEFAULT_ICO_MD5);
    }
    for (const url of [
      "/site/brand/wlabs/apple-touch-icon.png",
      "/site/brand/wlabs/icon-192.png",
      "/site/brand/wlabs/icon-512.png",
      "/site/brand/wlabs/manifest.webmanifest",
    ]) {
      const res = await request.get(url);
      expect(res.status(), url).toBe(200);
    }
  });

  test("the page head advertises the full icon set", async ({ page }) => {
    await page.goto("/ko");
    // WOS-389: the .ico is no longer `rel="shortcut icon"` — that let
    // Chrome/Edge/Firefox prefer its exact `sizes` match over the
    // dark-mode-aware SVG, which is exactly the bug this ticket fixes (see
    // brand.ts's icon comment). It's declared `sizes="32x32"` so those
    // browsers fall through to the SVG, and the link is a second
    // `rel="icon"` entry instead.
    await expect(page.locator('link[rel="icon"][href*="wlabs/favicon.ico"][sizes="32x32"]')).toHaveCount(1);
    await expect(page.locator('link[rel="icon"][href*="wlabs/icon.svg"]')).toHaveCount(1);
    await expect(page.locator('link[rel="shortcut icon"]')).toHaveCount(0);
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
    await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
  });
});
