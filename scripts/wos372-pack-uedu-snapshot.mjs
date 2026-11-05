// WOS-372: pack the prerendered UEducation snapshot of the legacy Nuxt site
// (wsoftlabs-website-v2) into this app's public/, so the V3 Next process can
// serve it for ueducation.co.kr, www.ueducation.co.kr and uedu.wsoft.space
// while wlabs.space keeps rendering V3.
//
//   node scripts/wos372-pack-uedu-snapshot.mjs <path to .output/public>
//
// Produce the input from a worktree of wsoftlabs-website-v2 on branch
// WOS-372-uedu-snapshot (cut from a85e5a2, the last production commit before
// the 2026-10-28 V3 cutover):
//
//   NUXT_PUBLIC_BASE_URL="https://ueducation.co.kr/" corepack yarn generate
//
// ---------------------------------------------------------------------------
// WHY THIS TRIMS
//
// The raw Nuxt output is 177 MB, which cannot go into a repo that is 1.94 MB
// packed and whose deploy pipeline tars public/ and scps it to a t3.nano:
//
//   images/  150 MB  the untouched source PNGs
//   _ipx/     18 MB  the WebP variants <NuxtImg> actually points at
//   _nuxt/   1.1 MB  the client bundle
//   *.html   5.5 MB  39 prerendered pages
//
// Two reductions, both chosen so that NOT ONE URL CHANGES:
//
//   1. Drop any /images file reachable only through an _ipx URL. In
//      production IPX re-encoded per request (WOS-305: quality 75, WebP), so
//      visitors never received those sources — only the derivatives, which a
//      prerender bakes into _ipx/. Verified safe: <NuxtImg> emits both `src`
//      and `srcset` pointing at /_ipx/..., with no raw fallback.
//   2. Re-encode the PNGs that ARE requested directly, in place, as PNG, with
//      palette quantization. Same filename, same format, same Content-Type.
//
// Renaming those PNGs to .webp was tried and abandoned. The paths appear as
// string literals in the client bundle, where a <NuxtImg> src (which the
// browser turns into an _ipx URL at runtime, so the raw file is never
// fetched) is indistinguishable from a plain <img> binding (which needs the
// raw file under that exact name — e.g. our-projects/[id].vue's
// `<img :src="card.image">`). Guarding on "mentioned in JS" protected
// correctness but left almost nothing convertible. Quantizing in place gets
// most of the saving with none of the URL risk.
//
// .br/.gz sidecars are dropped: Next serves public/ itself and does no
// encoding negotiation against precompressed neighbours.
//
// ---------------------------------------------------------------------------
// WHAT GOES WHERE
//
//   _ipx/ _nuxt/ images/ fonts/  -> root, untouched, no reference rewriting
//   *.html, _payload.json,
//   api/*, favicon*, apple-touch -> public/legacy/, references rewritten
//
// None of the four root trees exists in this app's public/ (which holds only
// favicon.ico, site/ and wlabs-icon.svg), so nothing collides. favicon.ico
// WOULD have collided, which is why the icons move under /legacy/ — their
// references are static <link> tags, never recomputed at runtime, so they are
// safe to rewrite. api/{sitemap.xml,robots.txt,rss.xml} move for a different
// reason: left at root they would shadow Payload's /api/[...slug] catch-all
// for every host, serving UEducation's sitemap on wlabs.space.
//
// Page URLs are deliberately NOT rewritten. `<NuxtLink to="/about-us">` stays
// href="/about-us" so the address bar keeps v2's real URLs, and the
// host-scoped rewrites in next.config.ts map them onto the files. That is
// also why app.baseURL was left alone in the Nuxt build: setting it would
// have prefixed the Vue router too, putting /legacy/ in the address bar.

import {
  readdirSync, statSync, readFileSync, writeFileSync,
  mkdirSync, copyFileSync, existsSync, rmSync,
} from "node:fs";
import { join, dirname, relative } from "node:path";
import sharp from "sharp";

const SRC = process.argv[2];
const ROOT_OUT = join(process.cwd(), "public");

if (!SRC || !existsSync(join(SRC, "index.html"))) {
  console.error("usage: node scripts/wos372-pack-uedu-snapshot.mjs <path to .output/public>");
  console.error("(the directory must contain index.html)");
  process.exit(1);
}

const TEXT_RE = /\.(html|css|js|mjs|json|xml|txt)$/i;
const PNG_RE = /\.png$/i;
const SIDECAR_RE = /\.(br|gz)$/i;

// Both URL patterns are anchored on a file extension and matched
// non-greedily. That anchor is load-bearing: a permissive "run to the next
// quote" class swallows whatever follows the URL, because these strings sit
// in minified JS (terminated by a backtick, comma or colon) and in HTML
// attributes where an apostrophe is escaped as &#39; — both of which contain
// characters otherwise legal in a path.
const EXT = String.raw`(?:png|jpe?g|webp|svg|gif|webm|mp4|ico|woff2?|js|mjs|css|json|xml|txt)`;

/** /_ipx/<modifiers>/images/... — capture group 1 is the source path. */
const IPX_URL_RE = new RegExp(
  String.raw`\/_ipx\/[^\s"'\`)\\]+?(\/images\/[^\s"'\`)\\]+?\.${EXT})`,
  "g",
);
/** A plain /images/... reference. */
const IMAGE_URL_RE = new RegExp(
  String.raw`\/images\/[A-Za-z0-9._~%\-\/\$\{\}]+?\.${EXT}`,
  "g",
);
// The only references that are rewritten, and they go two different ways.
//
// The three generated documents get the conventional root URLs — /sitemap.xml
// rather than v2's /api/sitemap.xml — because that is what robots.txt
// advertises to crawlers and what next.config.ts maps back onto the files.
// Leaving them under /api/ would also have meant exposing /legacy/ in a
// public, indexable URL.
const SEO_DOC_RE = /\/api\/(sitemap\.xml|robots\.txt|rss\.xml)/g;
/** Icons move under /legacy/ so they cannot collide with this app's own. */
const ICON_URL_RE = new RegExp(
  String.raw`\/(?:favicon(?:-\d+x\d+)?\.(?:ico|png)|apple-touch-icon\.png)`,
  "g",
);
/** Trees that stay at their original root path, untouched. */
const ROOT_TREES = ["/_ipx/", "/_nuxt/", "/images/", "/fonts/"];

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const all = walk(SRC).filter((p) => !SIDECAR_RE.test(p));
const rel = (p) => "/" + relative(SRC, p).split("\\").join("/");

// ---------------------------------------------------------------------------
// Pass 1 — classify every /images reference in the output.
// ---------------------------------------------------------------------------
// A reference containing ${...} is built at runtime — OurWorksHeader's
// `/images/home/devtools/devicon_${tool}.webp`, the language flags, the
// contact icons, the per-project image sets. Concrete filenames are not
// knowable statically, so the containing directory is kept, truncated at the
// first ${ so a placeholder in a *directory* segment still resolves.
const direct = new Set();
const ipxSources = new Set();
const keepDirs = new Set();

for (const f of all.filter((p) => TEXT_RE.test(p))) {
  const txt = readFileSync(f, "utf8");
  for (const m of txt.matchAll(IPX_URL_RE)) ipxSources.add(decodeURIComponent(m[1]));
  // Blank out _ipx URLs first, so the source path embedded in each one is not
  // mistaken for a direct use of the raw file.
  for (const m of txt.replace(IPX_URL_RE, "").matchAll(IMAGE_URL_RE)) {
    const url = decodeURIComponent(m[0]);
    if (url.includes("${")) {
      keepDirs.add(url.slice(0, url.lastIndexOf("/", url.indexOf("${")) + 1));
    } else {
      direct.add(url);
    }
  }
}
const keepDirList = [...keepDirs];

// A directory kept for a runtime-built path still drops the files IPX owns.
// Every page using one of those patterns is prerendered, so each concrete
// filename IPX could be asked for already has a baked derivative and the raw
// bytes behind it are unreachable. Without this, keeping
// /images/revamp/our-projects/${id}/ alone re-adds 28 MB that nothing
// requests. A file referenced plainly as well stays.
const isKept = (url) =>
  direct.has(url) ||
  (!ipxSources.has(url) && keepDirList.some((d) => url.startsWith(d)));

// ---------------------------------------------------------------------------
// Pass 2 — write it all out.
// ---------------------------------------------------------------------------
// _ipx first: an _ipx URL embeds its own source path, so it is consumed whole
// and returned untouched; otherwise the inner /images/... would be matched
// again. Image paths are never rewritten (see the header) — IMAGE_URL_RE is
// in the alternation purely so it consumes those tokens and they cannot be
// partially matched by anything else.
const REWRITE_RE = new RegExp(
  `${IPX_URL_RE.source}|${SEO_DOC_RE.source}|${ICON_URL_RE.source}|${IMAGE_URL_RE.source}`,
  "g",
);

function rewrite(txt) {
  return txt.replace(REWRITE_RE, (m) => {
    if (m.startsWith("/_ipx/") || m.startsWith("/images/")) return m;
    if (m.startsWith("/api/")) return m.replace(SEO_DOC_RE, "/$1");
    return "/legacy" + m;
  });
}

/** Root trees keep their path; everything else nests under /legacy/. */
function out(url) {
  const nested = ROOT_TREES.some((t) => url.startsWith(t)) ? url : "/legacy" + url;
  const p = join(ROOT_OUT, nested.replace(/^\//, ""));
  mkdirSync(dirname(p), { recursive: true });
  return p;
}

// Clear only what this script owns, so the app's own public/ files survive.
for (const d of ["legacy", "_ipx", "_nuxt", "images", "fonts"]) {
  const p = join(ROOT_OUT, d);
  if (existsSync(p)) rmSync(p, { recursive: true, force: true, maxRetries: 5 });
}

let textCount = 0, copyCount = 0;
for (const f of all) {
  const url = rel(f);
  if (url.startsWith("/images/")) continue; // handled below
  if (TEXT_RE.test(f)) {
    writeFileSync(out(url), rewrite(readFileSync(f, "utf8")));
    textCount++;
  } else {
    copyFileSync(f, out(url));
    copyCount++;
  }
}

let droppedBytes = 0, droppedCount = 0;
let optIn = 0, optOut = 0, optCount = 0, verbatim = 0;

for (const f of all) {
  const url = rel(f);
  if (!url.startsWith("/images/")) continue;
  const size = statSync(f).size;
  if (!isKept(url)) {
    droppedBytes += size;
    droppedCount++;
    continue;
  }
  if (PNG_RE.test(url)) {
    // Palette quantization. Never write a result that grew.
    const buf = await sharp(f).png({ quality: 80, compressionLevel: 9, palette: true }).toBuffer();
    if (buf.length < size) {
      writeFileSync(out(url), buf);
      optIn += size;
      optOut += buf.length;
      optCount++;
      continue;
    }
  }
  copyFileSync(f, out(url));
  verbatim++;
}

// A manifest of the page routes this snapshot actually contains.
//
// next.config.ts turns each entry into its own exact rewrite instead of using
// one catch-all pattern. A catch-all has to rewrite unknown paths too, and
// the resulting miss does not fall through to `fallback`: V3's
// /[locale]/[...rest] dynamic route matches the rewritten path first and
// 404s, so v2's own 404 page would never be served. Enumerating removes the
// miss entirely — anything not listed is a genuine 404 by construction.
const routes = walk(join(ROOT_OUT, "legacy"))
  .filter((p) => p.endsWith("index.html"))
  .map((p) => "/" + relative(join(ROOT_OUT, "legacy"), p).split("\\").join("/"))
  .map((u) => u.replace(/\/index\.html$/, ""))
  .map((u) => (u === "" ? "/" : u))
  .sort();
writeFileSync(join(ROOT_OUT, "legacy", "_routes.json"), JSON.stringify(routes, null, 2) + "\n");

const total = ROOT_TREES.map((t) => t.replace(/\//g, ""))
  .concat("legacy")
  .map((d) => join(ROOT_OUT, d))
  .filter((p) => existsSync(p))
  .flatMap((p) => walk(p))
  .reduce((s, p) => s + statSync(p).size, 0);

const mb = (b) => (b / 1048576).toFixed(1) + " MB";
console.log(`rewritten text files : ${textCount}`);
console.log(`copied verbatim      : ${copyCount + verbatim}`);
console.log(`PNGs optimized       : ${optCount}  ${mb(optIn)} -> ${mb(optOut)}`);
console.log(`images dropped       : ${droppedCount}  ${mb(droppedBytes)}  (reachable only via _ipx)`);
console.log(`snapshot total       : ${mb(total)}`);
