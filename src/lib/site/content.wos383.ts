// The import attribute is required by Node's own ESM loader (which is what
// Playwright's test runner uses to load this module chain) — webpack/
// Turbopack (the Next.js build) accept it too, so one import statement
// works in both contexts.
import rawProducts from "./content.wos383.products.json" with { type: "json" };

// WOS-383: Karlo Perez's 27 Nov 2026 Projects & Products handoff (Jira
// attachment handoff-products-projects-2026-11-27.zip). Supersedes
// V3_CONTENT.productPages the same way WOS341_PHOTOS/WOS358_SHOTS supersede
// pieces of the harvest in content.ts — content.generated.ts is a verbatim
// harvest of an index.html that predates this pass (SkinArch, three
// products, no "about"/"video"/"gallery"/"goals"/"setup"/"faq" sections) and
// re-running the extractor against it would never pick these up, so this is
// the override layer instead.
//
// `content.wos383.products.json` is the handoff's own `content/products.json`
// copied in byte-for-byte (diff it against the zip to audit) — a literal
// transcription, same tuple shapes content.generated.ts already uses
// ([en, ko] pairs; feats/steps/facts/goals/setup/faq as
// [enTitle, koTitle, enBody, koBody]). This file is the thin typed layer on
// top: it resolves each product's media paths against this repo's public
// directory and the README's "Before going live: approvals" hold list, and
// adds three things the JSON has no field for at all (see each const below).
//
// This module has no dependency on content.ts (content.ts depends on this),
// keeping it a leaf data module like content.generated.ts.

export type Bilingual2 = readonly [string, string];
export type Bilingual4 = readonly [string, string, string, string];

export type RawRel = { k: "proj"; id: string; ab: string; t: string } | { k: "svc"; ab: string; t: Bilingual2 };

export type RawProductPage = {
  name: string;
  cat: Bilingual2;
  ruo: boolean;
  dev?: boolean;
  topic: string;
  lead: Bilingual2;
  feats: Bilingual4[];
  steps: Bilingual4[];
  whoH: Bilingual2;
  who: Bilingual2;
  facts: Bilingual4[];
  note: Bilingual2 | null;
  rel: RawRel[];
  about: Bilingual2[];
  video: { label: Bilingual2; pending: boolean };
  gallery: Bilingual2[];
  goals: Bilingual4[];
  setup: Bilingual4[];
  faq: Bilingual4[];
  media: { video: string; poster: string; overview: string; gallery: string[] };
};

export const WOS383_PRODUCT_IDS = ["skinarch", "wiz", "brainarch", "familytree", "willy"] as const;
export type Wos383ProductId = (typeof WOS383_PRODUCT_IDS)[number];

export const WOS383_PRODUCTS: Record<Wos383ProductId, RawProductPage> = rawProducts as unknown as Record<
  Wos383ProductId,
  RawProductPage
>;

// ── Media clearance ────────────────────────────────────────────────────────
//
// The README's "Before going live: approvals" section holds three assets
// back from this pass:
//   - UNDULIX film (skinarch/video.mp4): awaiting review on AB-369
//   - Willy film v1.2 (willy/video.mp4): awaiting approval on MVP-683
//   - BrainArch video AND stills: held until the named compliance reviewer
//     signs off — read as the whole media/products/brainarch/ batch (poster,
//     overview and gallery are stills from the same shoot as the video), so
//     BrainArch ships no "See it" section and no Overview image this pass
// `HELD` is the only place this withholding is expressed — the handoff
// JSON's own `video.pending` flag is video-only and says nothing about
// BrainArch's stills, so the per-asset decision has to live here, not there.
// Clearing an asset later (see the ticket's "Karlo will confirm when each is
// cleared") is a one-line edit: drop its entry below and commit the file.
const HELD: Partial<Record<Wos383ProductId, { video?: boolean; overviewAndGallery?: boolean }>> = {
  skinarch: { video: true },
  willy: { video: true },
  brainarch: { video: true, overviewAndGallery: true },
};

export type SizedImage = { src: string; width: number; height: number };

export type ProductMedia = {
  overview: SizedImage | null;
  video: { src: string; poster: string } | null;
  gallery: readonly SizedImage[];
};

// Handoff paths read "media/products/<id>/<file>"; this repo serves the same
// tree from public/site/media/products/<id>/<file> — next.config.ts's
// `images.localPatterns` only allows /site/**, so new media has to land
// there regardless of where next/image enters the picture.
function publicMediaPath(handoffPath: string): string {
  return `/site/${handoffPath}`;
}

// Real intrinsic size per asset (read with PowerShell against each .webp's
// VP8 header while building this pass) — these aren't a uniform canvas
// (skinarch's g2/g3 are notably different ratios, familytree's overview is
// portrait), and next/image's width/height props only reserve layout space
// correctly, avoiding CLS, when they match the real file. `.lbox img`'s own
// `width:auto;height:auto` (site.css) means a wrong value here wouldn't
// visibly distort the lightbox, only cost a layout shift — still worth
// getting right.
const OVERVIEW_SIZE: Record<Wos383ProductId, { width: number; height: number }> = {
  skinarch: { width: 1400, height: 788 },
  brainarch: { width: 1400, height: 788 },
  willy: { width: 1400, height: 788 },
  familytree: { width: 960, height: 1578 },
  wiz: { width: 1400, height: 1385 },
};

const GALLERY_SIZE: Record<Wos383ProductId, { width: number; height: number }[]> = {
  skinarch: [
    { width: 1600, height: 1000 },
    { width: 1600, height: 691 },
    { width: 793, height: 495 },
    { width: 1600, height: 900 },
  ],
  brainarch: [
    { width: 1600, height: 900 },
    { width: 1600, height: 900 },
    { width: 1600, height: 900 },
    { width: 1600, height: 900 },
  ],
  willy: [
    { width: 1600, height: 900 },
    { width: 1600, height: 900 },
    { width: 1600, height: 900 },
    { width: 1600, height: 900 },
  ],
  familytree: [
    { width: 1600, height: 900 },
    { width: 1600, height: 900 },
    { width: 1600, height: 900 },
    { width: 1600, height: 900 },
  ],
  wiz: [
    { width: 1280, height: 720 },
    { width: 1280, height: 720 },
    { width: 1280, height: 720 },
    { width: 1280, height: 720 },
  ],
};

function resolveMedia(id: Wos383ProductId, raw: RawProductPage["media"]): ProductMedia {
  const held = HELD[id] ?? {};
  return {
    overview: held.overviewAndGallery ? null : { src: publicMediaPath(raw.overview), ...OVERVIEW_SIZE[id] },
    video: held.video ? null : { src: publicMediaPath(raw.video), poster: publicMediaPath(raw.poster) },
    gallery: held.overviewAndGallery
      ? []
      : raw.gallery.map((path, i) => ({ src: publicMediaPath(path), ...GALLERY_SIZE[id][i] })),
  };
}

export const WOS383_MEDIA: Record<Wos383ProductId, ProductMedia> = Object.fromEntries(
  WOS383_PRODUCT_IDS.map((id) => [id, resolveMedia(id, WOS383_PRODUCTS[id].media)]),
) as Record<Wos383ProductId, ProductMedia>;

// ── Card / hero images ──────────────────────────────────────────────────────
//
// Not a data field in products.json at all — the handoff ships these as
// loose files under assets/images/ instead (`proj-<id>.webp` for projects,
// a flat `<id>.webp` for most products). The existing convention templates
// `/site/img/${id}.webp` for both the card and the hero slot
// (ProductCard.tsx, ProductsPreview.tsx, products/[slug]/page.tsx); Willy
// breaks that by shipping two different images for the two slots
// (`willy-card.webp`, a flat logo card vs. `willy.webp`, a photographic
// hero), so this is explicit per product rather than derived from the id.
//
// BrainArch keeps its EXISTING image (already in public/site/img/brainarch.
// webp) rather than the handoff's new capture — that capture is part of the
// held compliance batch (see HELD above), so BrainArch's card/hero is
// unchanged by this pass.
export const WOS383_IMAGES: Record<Wos383ProductId, { card: string; hero: string }> = {
  skinarch: { card: "/site/img/skinarch.webp", hero: "/site/img/skinarch.webp" },
  wiz: { card: "/site/img/wiz.webp", hero: "/site/img/wiz.webp" },
  brainarch: { card: "/site/img/brainarch.webp", hero: "/site/img/brainarch.webp" },
  familytree: { card: "/site/img/familytree.webp", hero: "/site/img/familytree.webp" },
  willy: { card: "/site/img/willy-card.webp", hero: "/site/img/willy.webp" },
};

// ── Card copy ────────────────────────────────────────────────────────────
//
// Positional dictionary keys (work.pp1/pp2/pp3, home.p1/p2/p3) covered
// exactly three products; five breaks that, so card copy moves onto the
// product record (see content.ts's Product type) instead. products.json
// carries no card-teaser copy at all — "lead" is the full hero paragraph,
// too long for a card — so these are TRANSCRIBED VERBATIM from the
// handoff's own screenshots:
//   - cardBlurb (Work › Products panel) from after-work-products-new.jpg
//   - homeBlurb (Home's 3-card preview) from after-home-products.jpg
// UNDULIX/WIZ/BrainArch's cardBlurb reproduces the existing dictionary
// pp1/pp2/pp3 strings (unchanged by the handoff except the name), kept here
// as plain literals so all five products read from one place. English in
// both slots for the two new products, pending Karlo confirming the exact
// strings and Joseph's translator providing Korean (WOS-383 AC).
const CARD_BLURB: Record<Wos383ProductId, Bilingual2> = {
  skinarch: [
    "LC-OCT imaging and 3D skin structure analysis software. Layer measurement, region segmentation and 3D reconstruction inside a research workflow. Research software, not a diagnostic device.",
    "LC-OCT 영상과 3D 피부 구조 분석 소프트웨어. 층 구조 측정, 영역 분할, 3차원 재구성을 연구 워크플로 안에서 수행합니다. 진단 목적이 아닌 연구용 소프트웨어입니다.",
  ],
  wiz: [
    "An AI service assistant embedded in your website. It answers visitors' questions, guides application procedures and routes document requests to the right person. Designed for public-sector and education service desks.",
    "웹사이트에 내장되는 AI 서비스 어시스턴트. 방문자의 질문에 답하고, 신청 절차를 안내하고, 필요한 문서 요청을 담당자에게 연결합니다. 공공기관과 교육기관의 안내 업무에 맞춰 설계되었습니다.",
  ],
  brainarch: [
    "Brain CT image analysis software. Pre-processing, visualisation and AI analysis in one research workflow. Research software; it does not replace clinical judgement.",
    "뇌 CT 영상 분석 소프트웨어. 영상 전처리, 시각화, AI 분석을 하나의 연구 워크플로로 연결합니다. 연구용 소프트웨어이며 임상 판단을 대신하지 않습니다.",
  ],
  // WOS-383: transcribed from after-work-products-new.jpg; English carried
  // into the Korean slot pending Joseph's translator, as the README directs.
  familytree: [
    "우리家 turns the paper clan register (jokbo) into a family tree anyone can search. AI reads the Hanja register and records each person's source page.",
    "우리家 turns the paper clan register (jokbo) into a family tree anyone can search. AI reads the Hanja register and records each person's source page.",
  ],
  willy: [
    "W Labs' AI agent for teams: it answers from the team's own records and asks before it acts. In development.",
    "W Labs' AI agent for teams: it answers from the team's own records and asks before it acts. In development.",
  ],
};

const HOME_BLURB: Record<"skinarch" | "willy" | "familytree", Bilingual2> = {
  skinarch: [
    "Analysis software for LC-OCT imaging and 3D skin structure — measure, segment and reconstruct so researchers can turn complex image data into quantified information.",
    "Analysis software for LC-OCT imaging and 3D skin structure — measure, segment and reconstruct so researchers can turn complex image data into quantified information.",
  ],
  willy: [
    "W Labs' AI agent for teams: it answers from the team's own records and asks before it acts. In development.",
    "W Labs' AI agent for teams: it answers from the team's own records and asks before it acts. In development.",
  ],
  familytree: [
    "우리家 turns the paper clan register (jokbo) into a family tree anyone can search. AI reads the Hanja register and records each person's source page.",
    "우리家 turns the paper clan register (jokbo) into a family tree anyone can search. AI reads the Hanja register and records each person's source page.",
  ],
};

export function cardBlurb(id: Wos383ProductId): Bilingual2 {
  return CARD_BLURB[id];
}

export function homeBlurb(id: "skinarch" | "willy" | "familytree"): Bilingual2 {
  return HOME_BLURB[id];
}

// ── Work panel teaser chips + price key ────────────────────────────────────
//
// Same split as cardBlurb above: UNDULIX/WIZ/BrainArch's chips are unchanged
// from the existing TEASER map in content.ts (English-only, v3 never
// translates these); familytree/willy need new ones, and products.json has
// no chip field at all. INFERRED from each product's own "feats"/capabilities
// above (familytree: "AI reading, with sources" / "Search by name"; willy:
// "Asks before it acts" / "Says when it doesn't know") rather than
// transcribed from a screenshot — no after-work-products-new.jpg crop shows
// their chip row — so flag these specifically for Karlo to confirm.
export const WOS383_TEASER: Record<
  "familytree" | "willy",
  { chips: string[]; priceKey: "priceAsk" | "monthly" | "dev" }
> = {
  familytree: { chips: ["Hanja OCR", "Family tree", "Clan register"], priceKey: "priceAsk" },
  willy: { chips: ["Ask before it acts", "Team records", "In development"], priceKey: "dev" },
};
