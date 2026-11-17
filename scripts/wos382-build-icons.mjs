// WOS-382: replace the Vercel/create-next-app default favicon.ico that was
// accidentally shipped as the W Labs brand icon with a real set generated
// from the brand's own W mark.
//
//   node scripts/wos382-build-icons.mjs
//
// ---------------------------------------------------------------------------
// WHAT WAS WRONG
//
// public/favicon.ico and public/site/brand/wlabs/favicon.ico were both
// byte-identical copies of the stock Next.js/Vercel triangle-in-a-circle icon
// (25,931 bytes, md5 c30c7d42707a47a3f4591831641e50dc) — nobody ever swapped
// them for a W Labs asset. public/site/brand/wlabs/icon.svg (the `rel="icon"`
// SVG) was always correct, but Safari/iOS don't support SVG favicons at all
// and fall back to the .ico, so every Safari tab and every iOS bookmark/home
// screen icon showed the Vercel mark.
//
// ---------------------------------------------------------------------------
// WHAT THIS SCRIPT PRODUCES
//
// Source art: public/site/brand/wlabs/icon.svg, the W line-art mark (viewBox
// 0 0 224 118). Its own <style> block makes the stroke theme-aware via
// prefers-color-scheme — fine for an inline SVG, useless for a fixed-color
// .ico/.png. So this script strips that style, forces the path fill to
// white, and lays it over a #0A0D2E rounded square (brand.ts's own
// og.gradient[0]) at a fixed padding — the one combination that stays
// legible in both light- and dark-themed browser chrome.
//
// Rendered with sharp (already a Payload dependency, no new devDependency):
//   public/site/brand/wlabs/favicon.ico        16/32/48 PNG frames, hand-packed
//   public/site/brand/wlabs/apple-touch-icon.png  180x180
//   public/site/brand/wlabs/icon-192.png          192x192
//   public/site/brand/wlabs/icon-512.png          512x512
//   public/favicon.ico                           copy of the brand .ico —
//     this is the implicit path a browser requests when no <link> applies
//     (bookmarks, history); next.config.ts's uedu([...]) rewrites already
//     redirect this exact path to /legacy/favicon.ico on UEducation hosts,
//     so it staying W Labs-only here is safe.
//
// public/site/brand/wlabs/manifest.webmanifest is NOT generated here — it's
// static, hand-written once, and references icon-192.png/icon-512.png above.
//
// sharp can rasterize SVG and write PNG, but has no ICO encoder. The ICO
// container is trivial — a 6-byte ICONDIR header, one 16-byte ICONDIRENTRY
// per frame, then the raw frame bytes back to back — and every browser in
// this ticket's acceptance criteria (Chrome, Safari, mobile) accepts a PNG
// payload inside an ICO, so this writes the container by hand instead of
// adding a dependency for it.

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const brandDir = path.join(repoRoot, "public", "site", "brand", "wlabs");

const SOURCE_SVG = path.join(brandDir, "icon.svg");
const ICO_SIZES = [16, 32, 48];
const BG = "#0A0D2E";
const FG = "#FFFFFF";
// Fraction of the 512 canvas given to padding on each side — keeps the mark
// off the rounded corners at 16px.
const PADDING = 0.17;

function tileSvg(markBody, canvas) {
  const pad = Math.round(canvas * PADDING);
  const innerW = canvas - pad * 2;
  const scale = innerW / 224;
  const innerH = 118 * scale;
  const offsetY = (canvas - innerH) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas}" height="${canvas}" viewBox="0 0 ${canvas} ${canvas}">` +
    `<rect width="${canvas}" height="${canvas}" rx="${Math.round(canvas * 0.1875)}" fill="${BG}"/>` +
    `<g transform="translate(${pad}, ${offsetY}) scale(${scale})" fill="${FG}" fill-rule="evenodd" clip-rule="evenodd">` +
    markBody +
    `</g></svg>`;
}

async function render(markBody, size) {
  const svg = tileSvg(markBody, 512);
  return sharp(Buffer.from(svg), { density: 600 })
    .resize(size, size)
    .png()
    .toBuffer();
}

// Pack PNG frames into a single ICO (ICONDIR + N x ICONDIRENTRY + payloads).
function buildIco(frames) {
  const HEADER = 6;
  const ENTRY = 16;
  const header = Buffer.alloc(HEADER);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: 1 = icon
  header.writeUInt16LE(frames.length, 4);

  const entries = [];
  const payloads = [];
  let offset = HEADER + ENTRY * frames.length;
  for (const { size, png } of frames) {
    const entry = Buffer.alloc(ENTRY);
    entry.writeUInt8(size >= 256 ? 0 : size, 0); // width (0 means 256)
    entry.writeUInt8(size >= 256 ? 0 : size, 1); // height
    entry.writeUInt8(0, 2); // color palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8); // size of frame data
    entry.writeUInt32LE(offset, 12); // offset of frame data
    entries.push(entry);
    payloads.push(png);
    offset += png.length;
  }
  return Buffer.concat([header, ...entries, ...payloads]);
}

function assertValidIco(buf, expectedCount) {
  if (buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) {
    throw new Error("built ICO has a bad header");
  }
  const count = buf.readUInt16LE(4);
  if (count !== expectedCount) {
    throw new Error(`built ICO has ${count} entries, expected ${expectedCount}`);
  }
  for (let i = 0; i < count; i++) {
    const entryOffset = 6 + i * 16;
    const dataOffset = buf.readUInt32LE(entryOffset + 12);
    const dataSize = buf.readUInt32LE(entryOffset + 8);
    const sig = buf.subarray(dataOffset, dataOffset + 8).toString("hex");
    if (sig !== "89504e470d0a1a0a") {
      throw new Error(`entry ${i} is not a PNG payload (offset ${dataOffset})`);
    }
    if (dataOffset + dataSize > buf.length) {
      throw new Error(`entry ${i} overruns the buffer`);
    }
  }
}

async function main() {
  const rawSvg = readFileSync(SOURCE_SVG, "utf-8");
  const markBody = rawSvg
    .replace(/<style>[\s\S]*?<\/style>/, "")
    .replace(/<\/?svg[^>]*>/g, "")
    .trim();

  const icoFrames = [];
  for (const size of ICO_SIZES) {
    icoFrames.push({ size, png: await render(markBody, size) });
  }
  const ico = buildIco(icoFrames);
  assertValidIco(ico, ICO_SIZES.length);

  writeFileSync(path.join(brandDir, "favicon.ico"), ico);
  writeFileSync(path.join(repoRoot, "public", "favicon.ico"), ico);

  const appleTouch = await render(markBody, 180);
  writeFileSync(path.join(brandDir, "apple-touch-icon.png"), appleTouch);

  const icon192 = await render(markBody, 192);
  writeFileSync(path.join(brandDir, "icon-192.png"), icon192);

  const icon512 = await render(markBody, 512);
  writeFileSync(path.join(brandDir, "icon-512.png"), icon512);

  console.log("Wrote:");
  console.log(`  ${path.relative(repoRoot, path.join(brandDir, "favicon.ico"))} (${ico.length} bytes, ${ICO_SIZES.join("/")})`);
  console.log(`  ${path.relative(repoRoot, path.join(repoRoot, "public", "favicon.ico"))} (copy)`);
  console.log(`  ${path.relative(repoRoot, path.join(brandDir, "apple-touch-icon.png"))} (${appleTouch.length} bytes)`);
  console.log(`  ${path.relative(repoRoot, path.join(brandDir, "icon-192.png"))} (${icon192.length} bytes)`);
  console.log(`  ${path.relative(repoRoot, path.join(brandDir, "icon-512.png"))} (${icon512.length} bytes)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
