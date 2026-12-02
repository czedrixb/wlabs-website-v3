// WOS-385: derives the KindleUp and ToDon't project-case images from the
// real captures already sitting in the repo (public/images/our-works/
// updated-*), the same way WOS-358 derived yumtrack.webp from its 3-up
// composite. Kept as a script rather than a binary drop-in so the
// derivation is reviewable and reproducible (sibling of
// scripts/extract-v3-content.mjs; WOS-358's original is recoverable via
// `git show 7caa4f1:scripts/wos358-build-case-shots.mjs`).
import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT_DIR = path.join(ROOT, "public/site/img/cases");

// encouragement-generation.png is a 3909×1080 2-up composite: left panel is
// the app in its normal state, right panel a dimmed duplicate under a "Send
// Feedback" modal. Only the left panel represents the product. Its boundary
// was located by scanning the y=540 row for the background run between the
// panels (x 1911–1997, same technique as WOS-358).
const KINDLEUP = {
  src: path.join(ROOT, "public/images/our-works/updated-encouragement-generation/encouragement-generation.png"),
  out: path.join(OUT_DIR, "kindleup.webp"),
  panel: { left: 0, top: 0, width: 1911, height: 1080 },
  // 1911×1080 panel → fit to the house 1600 width (no letterbox needed).
  resize: { width: 1600 },
};

// focused-task.png is a single clean 1518×1080 capture — converted
// full-frame at its native size (upscaling to 1600 would soften it, and the
// WOS-383 shots already vary in size: ulms 1600×592, lingrid 1600×959).
const TODONT = {
  src: path.join(ROOT, "public/images/our-works/updated-focused-task/focused-task.png"),
  out: path.join(OUT_DIR, "todont.webp"),
  panel: null,
  resize: null,
};

async function build({ src, out, panel, resize }) {
  let img = sharp(src);
  if (panel) img = img.extract(panel);
  if (resize) img = img.resize(resize);
  // flatten like WOS-358's cream canvas did — these PNGs carry an alpha
  // channel, and WebP would otherwise keep fully-transparent corners.
  const info = await img
    .flatten({ background: "#F7FAFC" }) // var(--cream-2) ballpark, site.css
    .webp({ quality: 82 })
    .toFile(out);
  console.log(`wrote ${path.relative(ROOT, out)} ${info.width}x${info.height} (${info.size} bytes)`);
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  await build(KINDLEUP);
  await build(TODONT);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
