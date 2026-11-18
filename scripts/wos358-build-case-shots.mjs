// WOS-358: derives the YumTrack project-case image from the real capture
// already sitting in the repo (public/images/our-works/updated-food-calorie
// /food-calorie.png — a 3-up Nutrition Stats / Analyze Food / Sign in
// composite carried over from the previous site). Panel boundaries below
// were located by scanning the source's mid-row background runs; kept as a
// script rather than a binary drop-in so the derivation is reviewable and
// reproducible (sibling of scripts/extract-v3-content.mjs).
import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "public/images/our-works/updated-food-calorie/food-calorie.png");
const OUT_DIR = path.join(ROOT, "public/site/img/cases");
const OUT = path.join(OUT_DIR, "yumtrack.webp");

// Middle panel ("Analyze Food") — carries the logo, the AI tagline and the
// food photo, and crops more gracefully than the outer two.
const PANEL = { left: 1604, top: 0, width: 1519, height: 1080 };

const CANVAS = { width: 1600, height: 1000 };
const SITE_CREAM = "#F7FAFC"; // var(--cream-2) ballpark, site.css

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  const panel = await sharp(SRC).extract(PANEL).toBuffer();
  const panelMeta = await sharp(panel).metadata();

  // Fit the panel to the canvas height, letterbox the sides on cream rather
  // than cropping — keeps the logo and the Retake/Analyze Food row intact.
  const scale = CANVAS.height / panelMeta.height;
  const resizedWidth = Math.round(panelMeta.width * scale);
  const resized = await sharp(panel).resize({ height: CANVAS.height }).toBuffer();
  const left = Math.round((CANVAS.width - resizedWidth) / 2);

  await sharp({
    create: {
      width: CANVAS.width,
      height: CANVAS.height,
      channels: 3,
      background: SITE_CREAM,
    },
  })
    .composite([{ input: resized, left: Math.max(0, left), top: 0 }])
    .webp({ quality: 82 })
    .toFile(OUT);

  console.log(`wrote ${path.relative(ROOT, OUT)}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
