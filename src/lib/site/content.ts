import { V3_CONTENT } from "./content.generated";
import { V3_STRINGS } from "./dictionary.generated";
import {
  WOS383_PRODUCT_IDS,
  WOS383_PRODUCTS,
  WOS383_MEDIA,
  WOS383_IMAGES,
  WOS383_TEASER,
  cardBlurb,
  homeBlurb,
  type Wos383ProductId,
  type Bilingual2,
  type RawRel,
} from "./content.wos383";

// The site's people/projects/products/services content — the typed
// analogue of dictionary.ts, and the shape WOS-333's Payload collections
// seed from. Everything here is locale-agnostic: v3 stores content as
// [en, ko] tuples and switches with CSS (`html:lang(en) [lang="ko"].alt`);
// this port resolves locale on the server instead, so every string pair
// becomes a named `Bilingual` a caller picks `.ko`/`.en` off of.
//
// TEAM/GROUPS/PROJECTS/CATS/PRODUCT_PAGES come from content.generated.ts
// (scripts/extract-v3-content.mjs, harvested from the v3 design repo's own
// data tables). SERVICES comes from `SVC_ROWS`, which lives in Python
// (src/splice.py) rather than the built HTML, so there is nothing for that
// extractor to harvest — it's transcribed below instead, matching
// Band.tsx's pre-existing SERVICE_META (moved here so both Band and every
// Work/product/project page read one definition, not two). FAQ text
// already went through WOS-331's dictionary harvest (`spFaqQ1-8`); it's
// exposed here as a locale-agnostic array pulled straight from the raw
// generated dictionary, both languages, for WOS-333 to seed a collection
// from without calling siteT(locale) twice.

export type Bilingual = { ko: string; en: string };

function bi(en: string, ko: string): Bilingual {
  return { en, ko };
}

// ── Team ────────────────────────────────────────────────────────────────

export type TeamGroupId = "mgmt" | "dev" | "design" | "qa" | "biz" | "tbc";

export type TeamMember = {
  name: string;
  nameKo: string | null;
  role: Bilingual;
  photo: string | null;
  group: TeamGroupId;
};

export type TeamGroup = {
  id: TeamGroupId;
  label: Bilingual;
  members: TeamMember[];
};

// WOS-341: roster amendments on top of the v3 harvest — the v3 design
// repo's index.html predates these changes (and content.generated.ts must
// stay a verbatim harvest), so departures and new photos are applied here.
const WOS341_DEPARTED = new Set(["Zyra", "Winona"]);
const WOS341_PHOTOS: Record<string, string> = {
  Francis: "/site/team/Francis.webp",
  "John Rey": "/site/team/JohnRey.webp",
  Jericho: "/site/team/Jericho.webp",
  Sean: "/site/team/Sean.webp",
};

// Members who joined after the v3 harvest. `after` names the flat-order
// anchor they slot in behind — TEAM_GROUPS filters the flat array in
// order, so this also fixes their position within their group.
const WOS341_JOINED: { after: string; member: TeamMember }[] = [
  {
    after: "Gale",
    member: {
      name: "Windy",
      nameKo: null,
      role: bi("Marketing Specialist", "마케팅 스페셜리스트"),
      photo: "/site/team/Windy.webp",
      group: "biz",
    },
  },
];

// WOS-384: Boss Matt's directive — Joseph, Ricky and Sing move from
// Management to Developers with new titles. The v3 harvest predates it and
// content.generated.ts must stay verbatim, so it's applied here. Order
// matters: TEAM_GROUPS filters the flat array, so the flat-order move below
// is also what puts them behind Hoon inside Developers.
const WOS384_TO_DEV: Record<string, Bilingual> = {
  Joseph: bi("Lead Full-Stack Developer", "풀스택 리드 개발책임"),
  Ricky: bi("Full-Stack Developer", "풀스택 개발자"),
  Sing: bi("AI Engineer", "AI 엔지니어"),
};

// Flat, source order — Home's six-face teaser is TEAM.slice(0, 6), same as
// v3's own `TEAM.slice(0,6)` (site/index.html's renderTeam()).
export const TEAM: TeamMember[] = V3_CONTENT.team
  .filter(([name]) => !WOS341_DEPARTED.has(name))
  .map(([name, nameKo, roleEn, roleKo, photo, group]) => ({
    name,
    nameKo: nameKo || null,
    role: WOS384_TO_DEV[name] ?? bi(roleEn, roleKo),
    photo: WOS341_PHOTOS[name] ?? (photo || null),
    group: (WOS384_TO_DEV[name] ? "dev" : group) as TeamGroupId,
  }));

for (const { after, member } of WOS341_JOINED) {
  TEAM.splice(TEAM.findIndex((m) => m.name === after) + 1, 0, member);
}

// Reposition Joseph/Ricky/Sing behind Hoon, in that order — same splice
// trick WOS341_JOINED uses above, just moving existing members instead of
// inserting new ones.
const wos384Moved = ["Joseph", "Ricky", "Sing"].map(
  (name) => TEAM[TEAM.findIndex((m) => m.name === name)],
);
for (const m of wos384Moved) TEAM.splice(TEAM.indexOf(m), 1);
TEAM.splice(TEAM.findIndex((m) => m.name === "Hoon") + 1, 0, ...wos384Moved);

// GROUPS order, with empty groups dropped — `tbc` ("role to be confirmed")
// has no members in the current roster, so it never renders.
export const TEAM_GROUPS: TeamGroup[] = V3_CONTENT.groups
  .map(([id, en, ko]) => ({
    id: id as TeamGroupId,
    label: bi(en, ko),
    members: TEAM.filter((m) => m.group === id),
  }))
  .filter((g) => g.members.length > 0);

// ── Projects ────────────────────────────────────────────────────────────

export type ProjectCatId = "health" | "edu" | "lang" | "prod";

export type ProjectCat = { id: "all" | ProjectCatId; label: Bilingual };

// CATS[0] is v3's own leading 'all' entry (the unfiltered pill) — kept so
// filter-pill UIs can map straight over this array without special-casing
// the first item.
export const PROJECT_CATS: ProjectCat[] = V3_CONTENT.cats.map(([id, en, ko]) => ({
  id: id as ProjectCat["id"],
  label: bi(en, ko),
}));

// Keyed to ProjectArt.tsx's hand-ported ART map (its entries are
// presentation, not content — see that file's header for why they aren't
// generated).
export type ArtKey = "cells" | "plate" | "grid" | "bubbles" | "translate" | "card" | "checklist" | "wave" | "layers";

export type ProjectShot = { src: string; width: number; height: number };

export type Project = {
  id: string;
  cat: ProjectCatId;
  art: ArtKey;
  tag: Bilingual;
  title: Bilingual;
  desc: Bilingual;
  list: Bilingual[];
  shot: ProjectShot | null;
  // WOS-383: links a project case to its product page (only `skin` →
  // `skinarch`/UNDULIX today) — null for the other seven, which have no
  // product of their own.
  product: Wos383ProductId | null;
};

// WOS-358/WOS-383: real case screenshots, applied the same way WOS341_PHOTOS
// applies team photos — v3's own `SP_SHOT` capture map (site/index.html)
// only ever covered products, so there is nothing for content.generated.ts's
// harvest to carry over for a project case; this is the override layer
// instead. Width/height are the asset's own intrinsic size (not a uniform
// canvas — WOS-358's build script fixed every shot to 1600×1000, but the
// WOS-383 handoff's captures vary), read by ProjectShotHero's lightbox
// <Image>, which needs real dimensions rather than a hardcoded constant.
//
// `yumtrack` keeps its WOS-358 capture (1600×1000) rather than the handoff's
// `proj-yumtrack.webp` (981×749, visibly softer at this hero's render width)
// — flagged for Karlo in the PR; swap this entry once a larger capture
// lands.
//
// WOS-385: `kindleup`/`todont` round out the set. The handoff README's
// "their only captures are too small to stay sharp" only ever applied to
// the ≤792px `public/images/revamp/` crops — the 1080px-tall captures under
// `public/images/our-works/updated-*` are the same class of asset yumtrack
// was derived from, so these two go through the same pipeline
// (scripts/wos385-build-case-shots.mjs).
const WOS383_SHOTS: Record<string, ProjectShot> = {
  skin: { src: "/site/img/cases/skin.webp", width: 1600, height: 1000 },
  yumtrack: { src: "/site/img/cases/yumtrack.webp", width: 1600, height: 1000 },
  ulms: { src: "/site/img/cases/ulms.webp", width: 1600, height: 592 },
  pagoda: { src: "/site/img/cases/pagoda.webp", width: 1600, height: 1000 },
  lingrid: { src: "/site/img/cases/lingrid.webp", width: 1600, height: 959 },
  audiomint: { src: "/site/img/cases/audiomint.webp", width: 1600, height: 1000 },
  kindleup: { src: "/site/img/cases/kindleup.webp", width: 1600, height: 904 },
  todont: { src: "/site/img/cases/todont.webp", width: 1518, height: 1080 },
};

// WOS-383: Skin Optics rewritten as "UNDULIX — LC-OCT Skin Structure
// Research", linked to the UNDULIX product page — the one project-row
// content change in this pass (every other project keeps its harvested
// copy, only gaining a `shot` above). Transcribed verbatim from the
// handoff's content/projects.json; English carried into the Korean slot
// exactly as that file ships it.
const WOS383_PROJECT_OVERRIDES: Partial<
  Record<string, { tag: Bilingual2; title: Bilingual2; desc: Bilingual2; list: Bilingual2[]; product: Wos383ProductId }>
> = {
  skin: {
    tag: ["AI analysis / LC-OCT imaging", "AI analysis / LC-OCT imaging"],
    title: ["UNDULIX — LC-OCT Skin Structure Research", "UNDULIX — LC-OCT Skin Structure Research"],
    desc: [
      "The research behind UNDULIX: AI that finds the dermal–epidermal junction (DEJ) in LC-OCT skin scans and turns it into measurements a research team can review and export.",
      "The research behind UNDULIX: AI that finds the dermal–epidermal junction (DEJ) in LC-OCT skin scans and turns it into measurements a research team can review and export.",
    ],
    list: [
      ["AI DEJ segmentation on LC-OCT scans", "AI DEJ segmentation on LC-OCT scans"],
      ["DEJ measurements per subject, site and visit", "DEJ measurements per subject, site and visit"],
      ["2D slice review before export", "2D slice review before export"],
    ],
    product: "skinarch",
  },
};

export const PROJECTS: Project[] = V3_CONTENT.projects.map((p) => {
  const override = WOS383_PROJECT_OVERRIDES[p.id];
  const tag = override?.tag ?? p.tag;
  const title = override?.title ?? p.title;
  const desc = override?.desc ?? p.desc;
  const list = override?.list ?? p.list;
  return {
    id: p.id,
    cat: p.cat as ProjectCatId,
    art: p.art as ArtKey,
    tag: bi(tag[0], tag[1]),
    title: bi(title[0], title[1]),
    desc: bi(desc[0], desc[1]),
    list: list.map(([en, ko]) => bi(en, ko)),
    shot: WOS383_SHOTS[p.id] ?? null,
    product: override?.product ?? null,
  };
});

// A project's own category maps to one "home" service for cross-linking
// (the product/project detail pages' "Related" rail) — v3's `CAT_SVC`
// (site/index.html:3313). `lang` and `prod` both point at `intelligence`
// in the source; that isn't a typo, it's repeated verbatim.
export const CATEGORY_SERVICE: Record<ProjectCatId, ServiceId> = {
  health: "insight",
  edu: "creation",
  lang: "intelligence",
  prod: "intelligence",
};

// Which contact TOPICS id a project page's inquiry CTA preselects — v3's
// `CAT_TOPIC` (site/index.html:3597), verbatim (WOS-336).
export const CATEGORY_TOPIC: Record<ProjectCatId, string> = {
  health: "data",
  edu: "custom",
  lang: "ai",
  prod: "ai",
};

// ── Services ────────────────────────────────────────────────────────────
//
// SVC_ROWS (src/splice.py:651) authors these five rows in Python, not in
// the built HTML this ticket's extractor reads — so there is nothing to
// harvest automatically; transcribed here instead, replacing Band.tsx's
// private SERVICE_META (see that file) so Work's services panel and the
// product/project "Related" rails share one definition.

export type ServiceId = "intelligence" | "creation" | "insight" | "experience" | "evolution";

// Each svc-detail's "Related" rail — hand-authored per service directly in
// v3's markup (not a generated table, unlike SVC_ROWS itself), so it's
// transcribed here rather than harvested. `project`/`product` resolve
// against PROJECTS/PRODUCTS by id at render time; `static` is v3's own
// "고객사명 비공개" pattern — a named engagement whose client can't be
// disclosed, so it renders as inert text (`.rel-item.is-static`), not a
// link, with its own literal (non-dictionary) bilingual label.
// `abbr` on the project/product variants is the literal two-letter
// monogram the source hardcodes per entry (e.g. "YT" for YumTrack) — not
// computed, since a couple (like Skin Optics' "SO") don't follow a
// mechanical first-letters rule.
// `short` on the project variant is the rail's display name — v3's rail
// hardcodes the short product-style name per entry (`<span>YumTrack</span>`,
// index.html:2455-2459, same literal in both languages), never the card's
// full marketing title ("YumTrack — AI-Aided Diet and Calorie Tracker").
export type ServiceRelatedRef =
  | { kind: "project"; id: string; abbr: string; short: string }
  | { kind: "product"; id: ProductId; abbr: string }
  | { kind: "static"; abbr: string; label: Bilingual };

export type Service = {
  id: ServiceId;
  number: string; // '01'..'05', matches the source's own zero-padded numbering
  code: string; // 'INTELLIGENCE'..'EVOLUTION', the band's uppercase label
  name: Bilingual;
  // Abbreviation used by PRODUCT_PAGES' `rel[].ab` and CAT_SVC's cross-links.
  // Only AI/CS/DI ever appear in the v3 source's own cross-links (SkinArch/
  // BrainArch/WIZ never reference `experience` or `evolution`) — UX/MS
  // below are assigned for type completeness, not harvested from a source
  // reference.
  abbr: string;
  anchor: string; // the #svc-* id the Work services panel anchors to
  // Which contact TOPICS id this service's inquiry CTA preselects — v3's
  // own data-contact values on the five svc-detail cards (index.html:
  // 2455-2459), also the tuner's service→topic hand-off map (WOS-336).
  topic: string;
  weight?: number; // SpectrogramStack band weight; only `insight` deviates from 1
  // English-only technical-term chips shown under each svc-detail's body —
  // v3 never translates these (no bilingual span in the source markup).
  chips: string[];
  related: ServiceRelatedRef[];
  // Which dictionary caption the related rail uses — v3 picks this per
  // service by hand (svc-data's rail is captioned "관련 제품"/relatedProducts
  // even though one entry is a project), not by the entries' own kind.
  relatedCaption: "relatedLabel" | "relatedProducts";
};

export const SERVICES: Service[] = [
  {
    id: "intelligence",
    number: "01",
    code: "INTELLIGENCE",
    name: bi("AI & Intelligent Automation", "AI·지능형 자동화"),
    abbr: "AI",
    anchor: "svc-ai",
    topic: "ai",
    chips: ["Computer vision", "NLP / LLM", "Workflow AI"],
    related: [
      { kind: "project", id: "yumtrack", abbr: "YT", short: "YumTrack" },
      { kind: "project", id: "kindleup", abbr: "KU", short: "KindleUp" },
      { kind: "project", id: "audiomint", abbr: "AM", short: "AudioMint" },
    ],
    relatedCaption: "relatedLabel",
  },
  {
    id: "creation",
    number: "02",
    code: "CREATION",
    name: bi("Custom Software Development", "맞춤 소프트웨어 개발"),
    abbr: "CS",
    anchor: "svc-custom",
    topic: "custom",
    chips: ["Web platforms", "SaaS", "Full-stack"],
    related: [
      { kind: "project", id: "ulms", abbr: "UE", short: "U Education LMS" },
      { kind: "project", id: "lingrid", abbr: "LG", short: "Lingrid" },
      { kind: "project", id: "todont", abbr: "TD", short: "ToDon't" },
    ],
    relatedCaption: "relatedLabel",
  },
  {
    id: "insight",
    number: "03",
    code: "INSIGHT",
    name: bi("Data & Imaging Intelligence", "데이터·이미징 인텔리전스"),
    abbr: "DI",
    anchor: "svc-data",
    topic: "data",
    weight: 1.1,
    chips: ["LC-OCT", "Segmentation", "3D reconstruction"],
    related: [
      { kind: "product", id: "skinarch", abbr: "SA" },
      { kind: "product", id: "brainarch", abbr: "BA" },
      { kind: "project", id: "skin", abbr: "SO", short: "Skin Optics" },
    ],
    relatedCaption: "relatedProducts",
  },
  {
    id: "experience",
    number: "04",
    code: "EXPERIENCE",
    name: bi("UI/UX & Product Design", "UI/UX·제품 디자인"),
    abbr: "UX",
    anchor: "svc-design",
    topic: "design",
    chips: ["Interface design", "Prototyping", "Design systems"],
    related: [
      { kind: "project", id: "pagoda", abbr: "PT", short: "Pagoda Talking Plus" },
      { kind: "product", id: "wiz", abbr: "WZ" },
    ],
    relatedCaption: "relatedLabel",
  },
  {
    id: "evolution",
    number: "05",
    code: "EVOLUTION",
    name: bi("Modernization & Support", "현대화·운영 지원"),
    abbr: "MS",
    anchor: "svc-ops",
    topic: "support",
    chips: ["Legacy migration", "Integration", "Maintenance"],
    related: [
      { kind: "static", abbr: "LD", label: bi("Logistics dispatch", "물류 배차") },
      { kind: "static", abbr: "PP", label: bi("Print platform", "인쇄 플랫폼") },
    ],
    relatedCaption: "relatedLabel",
  },
];

// ── Products ────────────────────────────────────────────────────────────
//
// WOS-383: widened from the harvested three to all five of Karlo's 27 Nov
// handoff, and PRODUCTS below now builds from content.wos383.ts's
// WOS383_PRODUCTS instead of V3_CONTENT.productPages — the handoff's own
// products.json carries UNDULIX/WIZ/BrainArch's existing fields unchanged
// (plus the rename) alongside familytree/willy's, so there is no longer a
// reason to read two sources for one record.

export type ProductId = Wos383ProductId;

export type ProductFeature = { title: Bilingual; body: Bilingual };
export type ProductStep = { title: Bilingual; body: Bilingual };
export type ProductFact = { label: Bilingual; body: Bilingual };
export type ProductFaqItem = { q: Bilingual; a: Bilingual };

// v3's `rel[]` mixes two reference shapes: a project (`k:'proj'`, carrying
// its own plain-string label — "Skin Optics" isn't translated either side
// in the source) and a service (`k:'svc'`, carrying a Bilingual label and
// the abbreviation that resolves against SERVICES).
export type ProductRel =
  | { kind: "project"; id: string; abbr: string; label: string }
  | { kind: "service"; abbr: string; label: Bilingual };

export type Product = {
  id: ProductId;
  name: string;
  cat: Bilingual;
  ruo: boolean;
  // WOS-383: Willy ships marked "In development" — its hero carries the
  // chip and its closing CTA asks about a pilot instead of "Ask about …".
  dev: boolean;
  topic: string;
  lead: Bilingual;
  feats: ProductFeature[];
  steps: ProductStep[];
  whoH: Bilingual;
  who: Bilingual;
  facts: ProductFact[];
  note: Bilingual | null;
  rel: ProductRel[];
  // WOS-383: the five new product-page sections, in the README's render
  // order (Overview → Capabilities → See it → Why it exists → How it fits
  // → Getting started → Who it is for → Good to know). `media` governs
  // whether "See it" (and Overview's image) renders at all — see
  // content.wos383.ts's HELD for which assets this pass withholds.
  about: Bilingual[];
  goals: ProductFeature[];
  setup: ProductStep[];
  faq: ProductFaqItem[];
  gallery: Bilingual[];
  media: {
    overview: { src: string; width: number; height: number } | null;
    video: { src: string; poster: string; label: Bilingual } | null;
    gallery: readonly { src: string; width: number; height: number }[];
  };
  cardImage: string;
  heroImage: string;
  // The Work → Products panel's short card teaser and Home's 3-card preview
  // blurb (homeBlurb is null for the two products Home doesn't show), plus
  // English-only chips (v3 never translates these) and which price-line
  // dictionary key applies. Hand-authored directly in the panels' own
  // markup, not part of PRODUCT_PAGES — see this file's header on that
  // split, and content.wos383.ts's header on cardBlurb/homeBlurb/chips'
  // provenance for the two new products.
  cardBlurb: Bilingual;
  homeBlurb: Bilingual | null;
  teaserChips: string[];
  priceKey: "priceAsk" | "monthly" | "dev";
};

const TEASER: Record<ProductId, { chips: string[]; priceKey: Product["priceKey"] }> = {
  skinarch: { chips: ["LC-OCT", "3D skin analysis", "Quantification"], priceKey: "priceAsk" },
  wiz: { chips: ["Website embed", "Q&A", "Document requests"], priceKey: "monthly" },
  brainarch: { chips: ["CT imaging", "Visualization", "AI analysis"], priceKey: "priceAsk" },
  familytree: WOS383_TEASER.familytree,
  willy: WOS383_TEASER.willy,
};

function toRel(r: RawRel): ProductRel {
  if (r.k === "proj") {
    return { kind: "project", id: r.id, abbr: r.ab, label: r.t as string };
  }
  const t = r.t as readonly [string, string];
  return { kind: "service", abbr: r.ab, label: bi(t[0], t[1]) };
}

export const PRODUCTS: Record<ProductId, Product> = Object.fromEntries(
  WOS383_PRODUCT_IDS.map((id) => {
    const p = WOS383_PRODUCTS[id];
    const media = WOS383_MEDIA[id];
    const images = WOS383_IMAGES[id];
    return [
      id,
      {
        id,
        name: p.name,
        cat: bi(p.cat[0], p.cat[1]),
        ruo: p.ruo,
        dev: p.dev ?? false,
        topic: p.topic,
        lead: bi(p.lead[0], p.lead[1]),
        feats: p.feats.map(([enT, koT, enB, koB]) => ({ title: bi(enT, koT), body: bi(enB, koB) })),
        steps: p.steps.map(([enT, koT, enB, koB]) => ({ title: bi(enT, koT), body: bi(enB, koB) })),
        whoH: bi(p.whoH[0], p.whoH[1]),
        who: bi(p.who[0], p.who[1]),
        facts: p.facts.map(([enL, koL, enB, koB]) => ({ label: bi(enL, koL), body: bi(enB, koB) })),
        note: p.note ? bi(p.note[0], p.note[1]) : null,
        rel: p.rel.map(toRel),
        about: p.about.map(([en, ko]) => bi(en, ko)),
        goals: p.goals.map(([enT, koT, enB, koB]) => ({ title: bi(enT, koT), body: bi(enB, koB) })),
        setup: p.setup.map(([enT, koT, enB, koB]) => ({ title: bi(enT, koT), body: bi(enB, koB) })),
        faq: p.faq.map(([enQ, koQ, enA, koA]) => ({ q: bi(enQ, koQ), a: bi(enA, koA) })),
        gallery: p.gallery.map(([en, ko]) => bi(en, ko)),
        media: {
          overview: media.overview,
          video: media.video ? { ...media.video, label: bi(p.video.label[0], p.video.label[1]) } : null,
          gallery: media.gallery,
        },
        cardImage: images.card,
        heroImage: images.hero,
        cardBlurb: bi(cardBlurb(id)[0], cardBlurb(id)[1]),
        homeBlurb:
          id === "skinarch" || id === "willy" || id === "familytree"
            ? bi(homeBlurb(id)[0], homeBlurb(id)[1])
            : null,
        teaserChips: TEASER[id].chips,
        priceKey: TEASER[id].priceKey,
      },
    ];
  }),
) as Record<ProductId, Product>;

// Work › Products panel order, from the handoff's after-work-products-new.jpg:
// UNDULIX, WIZ, BrainArch, 우리家, Willy.
export const PRODUCT_ORDER: ProductId[] = ["skinarch", "wiz", "brainarch", "familytree", "willy"];

// Home's 3-card preview, from after-home-products.jpg — WIZ Assistant and
// BrainArch stay Work-only, per the README.
export const HOME_PRODUCT_ORDER: Extract<ProductId, "skinarch" | "willy" | "familytree">[] = [
  "skinarch",
  "willy",
  "familytree",
];

// ── FAQ ─────────────────────────────────────────────────────────────────
//
// v3 has 8 Q/A pairs (`spFaqQ1-8`/`spFaqA1-8`, harvested by WOS-331's
// dictionary extractor); Home shows the first 4 (Faq.tsx keeps doing that,
// unchanged, straight off `siteT(locale).faq`) and the full set backs a
// future full FAQ view and the WOS-333 faq collection. Sourced straight
// from the raw generated dictionary rather than a per-locale `siteT()`
// call, since this array — like everything else in this file — is
// locale-agnostic.

export type FaqItem = { q: Bilingual; a: Bilingual };

const faqKo = V3_STRINGS.ko.faq;
const faqEn = V3_STRINGS.en.faq;

export const FAQ: FaqItem[] = [
  { q: bi(faqEn.q1, faqKo.q1), a: bi(faqEn.a1, faqKo.a1) },
  { q: bi(faqEn.q2, faqKo.q2), a: bi(faqEn.a2, faqKo.a2) },
  { q: bi(faqEn.q3, faqKo.q3), a: bi(faqEn.a3, faqKo.a3) },
  { q: bi(faqEn.q4, faqKo.q4), a: bi(faqEn.a4, faqKo.a4) },
  { q: bi(faqEn.q5, faqKo.q5), a: bi(faqEn.a5, faqKo.a5) },
  { q: bi(faqEn.q6, faqKo.q6), a: bi(faqEn.a6, faqKo.a6) },
  { q: bi(faqEn.q7, faqKo.q7), a: bi(faqEn.a7, faqKo.a7) },
  { q: bi(faqEn.q8, faqKo.q8), a: bi(faqEn.a8, faqKo.a8) },
];

// ── Insights ────────────────────────────────────────────────────────────
//
// WOS-342: the old 5-item INSIGHTS table (headed by WOS-331's n1h..n5p
// dictionary harvest) is gone — v3's Insights rebuild replaced those list-
// only items with six fully-written static articles, and WOS-346 moved the
// articles themselves into the AISEN Blog Creator: they now arrive through
// src/lib/aisen.ts and merge with the CMS posts in
// src/lib/site/insightsIndex.ts (taxonomy in insightTaxonomy.ts).

// ── Contact topics ──────────────────────────────────────────────────────
//
// v3's `TOPICS` (site/index.html:3218) — the /contact form's topic
// <select> options (WOS-334). Single source of truth for the form's
// options, the Inquiries collection's `topic` select field options, and
// the contact route handler's server-side topic validation — none of
// those should retype this list.

export type Topic = { id: string; label: Bilingual };

// WOS-383: the harvested "skinarch" topic option is still labelled
// "SkinArch" (v3's own TOPICS table predates the rename) — this is the
// Contact sheet's topic <select>, mounted once in SiteChrome and present on
// every page, so it's the one place a literal "SkinArch" would otherwise
// survive the rest of this pass. Same override-map pattern as
// WOS341_PHOTOS/WOS383_SHOTS, scoped to the one id that changed.
const WOS383_TOPIC_LABELS: Record<string, Bilingual2> = {
  skinarch: ["UNDULIX", "UNDULIX"],
};

export const TOPICS: Topic[] = V3_CONTENT.topics.map(([id, ko, en]) => ({
  id,
  label: WOS383_TOPIC_LABELS[id] ? bi(WOS383_TOPIC_LABELS[id][0], WOS383_TOPIC_LABELS[id][1]) : bi(en, ko),
}));

// ── Chip glossary (WOS-336) ─────────────────────────────────────────────
//
// v3's `CHIP_TIPS` (site/index.html:3688) — the 23 technical-term
// definitions behind every `.chip[data-tip]` tooltip, and the search
// index's `kind: "term"` glossary entries. The term itself is the chip's
// visible English text (v3 never translates the terms, only the
// definitions), so it doubles as the lookup key.

export type ChipTip = { term: string; tip: Bilingual };

export const CHIP_TIPS: ChipTip[] = Object.entries(V3_CONTENT.chipTips).map(([term, [en, ko]]) => ({
  term,
  tip: bi(en, ko),
}));

// ── Company reading log (WOS-336) ───────────────────────────────────────
//
// The sp-rail's 27 entries. Structure (ids, types, fractional-year rail
// positions, dates, the p24 break-line figures) comes from the generated
// V3_CONTENT.rail rows; each row's text arrives as v3 `data-i` key names
// ("spRailTeamH") that join onto the `rail` dictionary namespace
// (scripts/v3-rail-manifest.mjs keeps the same suffixes) — resolved here
// into the Bilingual shape everything else in this file uses.

export type RailEntryType = "milestone" | "service" | "product" | "project" | "proof";

export type RailEntry = {
  id: string;
  type: RailEntryType;
  t: number; // fractional year, the entry's position on the rail axis
  total?: number; // the confirmed client-project total the p24 proof entry carries
  datetime: string; // <time datetime> value ("2026-09", "2026")
  dateLabel: string; // the displayed date ("2026-09", "c. 2026")
  circa: boolean;
  title: Bilingual;
  meta?: Bilingual;
  para: Bilingual;
  enote?: Bilingual;
  enoteRuo?: boolean;
  breakLine?: { named: number; undisclosed: number };
  link?: { href: string; label: string };
};

type RawRailEntry = {
  id: string;
  type: string;
  t: number;
  total?: number;
  datetime: string;
  dateLabel: string;
  circa: boolean;
  titleKey: string;
  metaKey?: string;
  paraKey: string;
  enoteKey?: string;
  enoteRuo?: boolean;
  breakLine?: { named: number; undisclosed: number };
  link?: { href: string; label: string };
};

const railKo = V3_STRINGS.ko.rail as Record<string, string>;
const railEn = V3_STRINGS.en.rail as Record<string, string>;

function railStr(v3Key: string): Bilingual {
  const suffix = v3Key.replace(/^spRail/, "");
  const field = suffix[0].toLowerCase() + suffix.slice(1);
  const ko = railKo[field];
  const en = railEn[field];
  if (ko === undefined || en === undefined) {
    throw new Error(
      `Rail entry references "${v3Key}" but rail.${field} isn't in the generated dictionary — ` +
        `add it to scripts/v3-rail-manifest.mjs and regenerate.`,
    );
  }
  return { ko, en };
}

// WOS-341: the team milestone's harvested title bakes in v3's "23 people"/
// "23명" headcount; the roster amendments above change TEAM.length, so the
// count is re-derived here. Same fragment-scoped replace as dictionary.ts's
// fixTeamCount (which can't be imported — it lives downstream of this file).
function fixRailTeamCount(title: Bilingual): Bilingual {
  return {
    ko: title.ko.replace(/23명/g, `${TEAM.length}명`),
    en: title.en.replace(/23 people/g, `${TEAM.length} people`),
  };
}

export const RAIL_ENTRIES: RailEntry[] = (V3_CONTENT.rail as readonly RawRailEntry[]).map((r) => ({
  id: r.id,
  type: r.type as RailEntryType,
  t: r.t,
  ...(r.total !== undefined ? { total: r.total } : {}),
  datetime: r.datetime,
  dateLabel: r.dateLabel,
  circa: r.circa,
  title: r.id === "team" ? fixRailTeamCount(railStr(r.titleKey)) : railStr(r.titleKey),
  ...(r.metaKey ? { meta: railStr(r.metaKey) } : {}),
  para: railStr(r.paraKey),
  ...(r.enoteKey ? { enote: railStr(r.enoteKey), enoteRuo: Boolean(r.enoteRuo) } : {}),
  ...(r.breakLine ? { breakLine: r.breakLine } : {}),
  ...(r.link ? { link: r.link } : {}),
}));

// ── Legal (WOS-354) ────────────────────────────────────────────────────────
//
// content.generated.ts's `legal` is v3's own `{ terms, privacy }` tree,
// harvested verbatim (scripts/extract-v3-content.mjs — `const LEGAL=` in
// the v3 source, site/index.html:3980-4035). Each section is v3's fixed
// `h → sub → p → li → sub2 → p2 → li2 → p3` field order (its own
// renderLegal(), index.html:4088-4103); toLegalSection below flattens that
// into an ordered block list so LegalDoc.tsx can render one `.map()` loop
// instead of reimplementing that field order.
//
// v3 bakes a numeral into every top-level heading ("1. Services", "2.
// ..."); that's stripped here and reapplied at render time from the
// section's final array position, so splicing the two PIPA sections below
// into `privacy` doesn't require renumbering the ported headings by hand.
// Sub-headings ("3.1 Permitted use") keep their authored numbers — both
// insertions land after section 4, so sections 1–3 (the only ones with
// sub-numbering) never move.

type RawLegalPair = readonly [string, string]; // [en, ko], v3's own order
type RawLegalSection = {
  h: RawLegalPair;
  sub?: RawLegalPair;
  p?: readonly RawLegalPair[];
  li?: readonly RawLegalPair[];
  sub2?: RawLegalPair;
  p2?: readonly RawLegalPair[];
  li2?: readonly RawLegalPair[];
  p3?: readonly RawLegalPair[];
};
type RawLegalDoc = { t: RawLegalPair; lead: readonly RawLegalPair[]; sec: readonly RawLegalSection[] };

export type LegalBlock =
  | { kind: "h3"; text: Bilingual }
  | { kind: "p"; text: Bilingual }
  | { kind: "ul"; items: Bilingual[] };
export type LegalSection = { heading: Bilingual; blocks: LegalBlock[] };
export type LegalDocId = "privacy" | "terms";
export type LegalDoc = {
  id: LegalDocId;
  title: Bilingual;
  lead: Bilingual[];
  sections: LegalSection[];
  effective: string;
};

function pair(p: RawLegalPair): Bilingual {
  return bi(p[0], p[1]);
}

function stripSectionNumber(p: RawLegalPair): Bilingual {
  return bi(p[0].replace(/^\d+\.\s*/, ""), p[1].replace(/^\d+\.\s*/, ""));
}

function toLegalSection(s: RawLegalSection): LegalSection {
  const blocks: LegalBlock[] = [];
  if (s.sub) blocks.push({ kind: "h3", text: pair(s.sub) });
  for (const p of s.p ?? []) blocks.push({ kind: "p", text: pair(p) });
  if (s.li) blocks.push({ kind: "ul", items: s.li.map(pair) });
  if (s.sub2) blocks.push({ kind: "h3", text: pair(s.sub2) });
  for (const p of s.p2 ?? []) blocks.push({ kind: "p", text: pair(p) });
  if (s.li2) blocks.push({ kind: "ul", items: s.li2.map(pair) });
  for (const p of s.p3 ?? []) blocks.push({ kind: "p", text: pair(p) });
  return { heading: stripSectionNumber(s.h), blocks };
}

function insertAfterHeadingEn(sections: LegalSection[], headingEn: string, section: LegalSection): void {
  const idx = sections.findIndex((s) => s.heading.en === headingEn);
  if (idx < 0) {
    throw new Error(`WOS-354: expected a "${headingEn}" section to insert after — did the v3 source change?`);
  }
  sections.splice(idx + 1, 0, section);
}

// WOS-354: the ported privacy policy claims PIPA compliance in its lead
// paragraph but doesn't carry the statute's own section scheme. These two
// sections are the gaps this ticket can close truthfully without inventing
// facts — a destruction procedure (general practice, no fixed numeric
// retention period; that number needs a business decision, tracked in the
// WOS-354 follow-up ticket) and the standard government remedy contacts
// (public, verifiable, no company-specific data required). 개인정보
// 보호책임자 and the 수탁자 명단 need real names/contacts this repo has no
// source for, so they stay in that follow-up rather than being guessed at
// here.
const DESTRUCTION_SECTION: LegalSection = {
  heading: bi("Destruction procedure and method", "파기절차 및 방법"),
  blocks: [
    {
      kind: "p",
      text: bi(
        "Personal information is destroyed without delay once the purpose for which it was collected has been achieved, except where applicable law requires it to be retained for a longer period.",
        "개인정보는 수집 및 이용목적이 달성되면 지체 없이 파기함을 원칙으로 하되, 관계 법령에 따라 보존이 필요한 경우에는 해당 기간 동안 보관합니다.",
      ),
    },
    {
      kind: "p",
      text: bi(
        "Personal information stored in electronic file form is deleted using a technical method that renders the records permanently unrecoverable. Personal information printed on paper is destroyed by shredding or incineration.",
        "전자적 파일 형태로 저장된 개인정보는 기록을 재생할 수 없는 기술적 방법을 사용하여 삭제하며, 종이에 출력된 개인정보는 분쇄기로 분쇄하거나 소각하여 파기합니다.",
      ),
    },
  ],
};

const REMEDY_SECTION: LegalSection = {
  heading: bi("Remedies for infringement of rights", "권익침해 구제방법"),
  blocks: [
    {
      kind: "p",
      text: bi(
        "If you believe your rights regarding personal information have been infringed, you may contact the following organisations for counselling, mediation or to file a report, in addition to contacting W Labs directly.",
        "개인정보와 관련하여 귀하의 권익이 침해되었다고 판단되는 경우, W Labs에 직접 연락하시는 것 외에도 아래 기관에 상담, 조정 신청 또는 신고하실 수 있습니다.",
      ),
    },
    {
      kind: "ul",
      items: [
        bi(
          "Personal Information Dispute Mediation Committee — 1833-6972 (dispute.kisa.or.kr)",
          "개인정보분쟁조정위원회 — 1833-6972 (dispute.kisa.or.kr)",
        ),
        bi(
          "Personal Information Infringement Report Center (KISA) — 118, no area code (privacy.kisa.or.kr)",
          "개인정보침해신고센터(한국인터넷진흥원) — (국번없이) 118 (privacy.kisa.or.kr)",
        ),
        bi(
          "Supreme Prosecutors' Office Cyber Investigation Division — 1301 (www.spo.go.kr)",
          "대검찰청 사이버수사과 — 1301 (www.spo.go.kr)",
        ),
        bi("National Police Agency Cyber Bureau — 182 (ecrm.police.go.kr)", "경찰청 사이버수사국 — 182 (ecrm.police.go.kr)"),
      ],
    },
  ],
};

// WOS-354: the v3 build never actually renders a 시행일자 despite §9/§7
// promising one — see this ticket's plan. Dated to this port.
const LEGAL_EFFECTIVE_DATE = "2026-10-23";

const rawLegal = V3_CONTENT.legal as unknown as { terms: RawLegalDoc; privacy: RawLegalDoc };

function toLegalDoc(id: LegalDocId, raw: RawLegalDoc): LegalDoc {
  const sections = raw.sec.map(toLegalSection);
  if (id === "privacy") {
    insertAfterHeadingEn(sections, "Data retention", DESTRUCTION_SECTION);
    insertAfterHeadingEn(sections, "Your rights", REMEDY_SECTION);
  }
  return {
    id,
    title: pair(raw.t),
    lead: raw.lead.map(pair),
    sections,
    effective: LEGAL_EFFECTIVE_DATE,
  };
}

export const LEGAL_DOCS: Record<LegalDocId, LegalDoc> = {
  terms: toLegalDoc("terms", rawLegal.terms),
  privacy: toLegalDoc("privacy", rawLegal.privacy),
};
