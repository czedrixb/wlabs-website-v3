// WOS-382: replace the Vercel/create-next-app default favicon.ico that was
// accidentally shipped as the W Labs brand icon with a real set generated
// from the brand's own W mark.
//
//   node scripts/wos382-build-icons.mjs
//
// ---------------------------------------------------------------------------
// WHAT WAS WRONG (round 1)
//
// public/favicon.ico and public/site/brand/wlabs/favicon.ico were both
// byte-identical copies of the stock Next.js/Vercel triangle-in-a-circle icon
// (25,931 bytes, md5 c30c7d42707a47a3f4591831641e50dc) — nobody ever swapped
// them for a W Labs asset. public/site/brand/wlabs/icon.svg (the `rel="icon"`
// SVG) was always correct, but Safari/iOS don't support SVG favicons at all
// and fall back to the .ico, so every Safari tab and every iOS bookmark/home
// screen icon showed the Vercel mark.
//
// WHAT WAS WRONG (round 2 — this version)
//
// The first fix for the above replaced the .ico/PNGs with an INVENTED
// treatment: the mark forced to white on a #0A0D2E rounded-square tile. That
// tile doesn't exist anywhere in the actual design — the v3 design reference
// (D:\Submit\wlabs-website-v3\site\index.html) declares only the bare,
// transparent, theme-aware SVG mark as its favicon, with no background and
// no square canvas at all. This version stops inventing a tile and instead
// rasterizes the literal reference artwork: the same bare mark, transparent
// background, fixed to its light-mode ink color (the one fixed rendering a
// static .ico/.png can actually produce, since neither format can evaluate
// prefers-color-scheme the way the inline SVG does).
//
// Known, accepted trade-off: a dark-ink mark on a transparent background is
// hard to see on a dark browser tab or a dark iOS home screen. The v3
// reference has the exact same limitation for any non-SVG context (it ships
// no apple-touch-icon or .ico at all) — this isn't an oversight, it's what
// "use the same favicon as the reference" means once you can't cheat with
// prefers-color-scheme. Do not "fix" this by reintroducing a background on
// only some of the outputs; all four raster sizes below stay consistent.
//
// ---------------------------------------------------------------------------
// WHAT THIS SCRIPT PRODUCES
//
// Source art: public/site/brand/wlabs/icon.svg, the W line-art mark (viewBox
// 0 0 224 118, landscape). Its own <style> block makes the fill theme-aware
// via prefers-color-scheme; this script keeps only the light-mode fill
// (#111) and renders the bare SVG — unchanged viewBox, no background rect,
// no padding tile — into each target size with sharp's `fit: "contain"`,
// which is exactly how a browser fits this same SVG into a square favicon
// slot: scaled to fit, centered, transparent letterboxing on the short axis.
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
// The reference's light-mode ink — icon.svg's own <style> default before the
// prefers-color-scheme override. This is the one fixed color a static raster
// can use to match what a browser shows today, in light mode, with no
// background and no tile — see the file header for why.
const INK = "#111";

// Strip the dark-mode override so the path keeps its light-mode fill, but
// otherwise leave the SVG exactly as authored: same viewBox, same aspect,
// no injected background.
function markOnly(rawSvg) {
  return rawSvg.replace(/<style>[\s\S]*?<\/style>/, `<style>path{fill:${INK};fill-rule:evenodd;clip-rule:evenodd}</style>`);
}

// High-density rasterize, then fit into a `size`x`size` square the same way
// a browser fits this landscape (224x118) SVG into a square favicon slot:
// scaled to fit, centered, transparent on the letterboxed axis. No rect, no
// recoloring beyond the light-mode ink already baked into the source above.
async function render(svg, size) {
  return sharp(Buffer.from(svg), { density: 600 })
    .resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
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
  const svg = markOnly(rawSvg);

  const icoFrames = [];
  for (const size of ICO_SIZES) {
    icoFrames.push({ size, png: await render(svg, size) });
  }
  const ico = buildIco(icoFrames);
  assertValidIco(ico, ICO_SIZES.length);

  writeFileSync(path.join(brandDir, "favicon.ico"), ico);
  writeFileSync(path.join(repoRoot, "public", "favicon.ico"), ico);

  const appleTouch = await render(svg, 180);
  writeFileSync(path.join(brandDir, "apple-touch-icon.png"), appleTouch);

  const icon192 = await render(svg, 192);
  writeFileSync(path.join(brandDir, "icon-192.png"), icon192);

  const icon512 = await render(svg, 512);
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
