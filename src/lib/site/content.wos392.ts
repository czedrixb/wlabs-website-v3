// The import attribute is required by Node's own ESM loader (which is what
// Playwright's test runner uses to load this module chain) — webpack/
// Turbopack (the Next.js build) accept it too, so one import statement
// works in both contexts. Same convention as content.wos383.ts.
import rawEn from "./content.wos392.serviceProducts.json" with { type: "json" };
import rawKo from "./content.wos392.serviceProducts.ko.json" with { type: "json" };
import type { Locale } from "@/lib/locale";

// WOS-392: Karlo Perez's 10 Dec 2026 Service Products handoff (Jira
// attachment handoff-service-products-2026-12-10.zip, WOS-391 design
// ticket). `content.wos392.serviceProducts.json` is the handoff's own
// `content/service-products.json` copied in byte-for-byte (diff it against
// the zip to audit) — same split as content.wos383.ts: a literal
// transcription plus this thin typed layer, which resolves media paths and
// adds the three things the JSON carries no field for at all (see each
// const below).
//
// `content.wos392.serviceProducts.ko.json` is a full Korean translation,
// same shape, same array order/lengths as the English file (validated at
// write time — every products[i]'s key set, and every nested array's
// length, matches its English counterpart 1:1, so `RawServiceProduct`
// types both files identically and no field can silently fall back to the
// wrong language). Product/brand names (YumTrack, Lingrid, AudioMint,
// UNDULIX, Willy, 우리家, MemoryFrame, 2ravel) are left untranslated either
// side, matching the rest of the site's own convention for those names.
// Tier names stay "Standard"/"Deluxe"/"Premium" in both languages — Kmong's
// own package-tier convention.
//
// This module has no dependency on content.ts (content.ts doesn't import it
// either — service products are kept off PRODUCTS/PRODUCT_ORDER, since they
// are priced packages, not platforms), keeping it a leaf data module like
// content.wos383.ts.

export type SpTier = {
  tier: "Standard" | "Deluxe" | "Premium";
  amount: string;
  title: string;
  body: string;
  specs: readonly [string, string][];
  // Only the lead product (891449) carries this — the four-row inclusion
  // checklist (Source code / Installer / Custom design / Code structure
  // comments, SP_INC below). Absent on every other product's tiers.
  inc?: readonly number[];
};

export type RawServiceProduct = {
  id: string;
  live?: boolean;
  draft?: boolean;
  cat: string;
  heroCat?: string;
  badge: string | null;
  img: boolean;
  title: string;
  h1?: string;
  crumb: string;
  sum: string;
  chips: readonly string[];
  from: string;
  delivery: string;
  topic: string;
  lead: string;
  who: { h2: string; lead: string; items: readonly string[] };
  caps: { h2: string; items: readonly (readonly [string, string])[] };
  see: string;
  pk: { lead: string; tiers: readonly SpTier[] };
  steps: { h2: string; lead: string; items: readonly (readonly [string, string])[] };
  need: { lead: string; req: readonly (readonly [string, string])[]; opt: readonly (readonly [string, string])[] };
  // Only 891449 carries this (the others have no "good to know" scope
  // section at all — ServiceProductPost skips the section when absent).
  scope?: { can: readonly string[]; cant: readonly string[] };
  faq: readonly (readonly [string, string])[];
  relH: string;
  // [initials, name, target] — target is "p:<project-id>" or "x:<product-id>"
  // (never v3's third "static, unlinkable" rel kind — every entry here
  // resolves to a real page).
  rel: readonly (readonly [string, string, string])[];
  other: readonly string[]; // 3 other service-product ids
  cta: readonly [string, string];
};

type Raw = {
  _note: string;
  kmongSeller: string;
  homeFeatured: readonly string[];
  products: readonly RawServiceProduct[];
};

const RAW_EN = rawEn as unknown as Raw;
const RAW_KO = rawKo as unknown as Raw;

export const KMONG_SELLER = RAW_EN.kmongSeller;

// The four-row inclusion checklist 891449's Standard/Deluxe/Premium tiers
// check off (`inc: [1,1,0,0]` etc.) — NOT a products.json field (the
// snippet's renderServiceProduct() reads it from a `SP_INC` global the
// handoff doesn't ship in snippets/, since the reference build defines it
// once elsewhere in the static page). Transcribed from
// screenshots/after-post-891449-packages.jpg instead, in the same order
// the inc arrays use.
export const SP_INC = ["Source code", "Installer", "Custom design", "Code structure comments"] as const;

// Readable slugs for /services/<slug> — NOT a products.json field (the
// handoff's own routes use the raw Kmong gig number, #service/<gig>).
// Authored here from each product's `crumb`; flag for Matt/Karlo to confirm
// before the five draft gigs' Kmong links go live, the same way
// content.wos383.ts flags WOS383_TEASER's inferred chips.
export const SP_SLUG: Record<string, string> = {
  "891449": "ai-document-image-automation",
  "900771": "ai-agent-company-records",
  "900778": "ai-family-tree-jokbo",
  "900789": "pharma-sfe-crm",
  "900793": "ai-news-style-stories",
  "900799": "ai-travel-planner",
  "902757": "b2b-marketing-content-automation",
  "902762": "ai-translation-management",
  "902790": "ai-food-calorie-analysis",
  "902797": "ai-customer-intake-portal",
  "902800": "ai-social-posts-branch-stories",
};

export const SP_BY_SLUG: Record<string, string> = Object.fromEntries(Object.entries(SP_SLUG).map(([id, slug]) => [slug, id]));

// English is the canonical list for enumeration — ids, order and array
// length are identical in both language files (validated when the Korean
// file was written: every products[i] has the same key set and every
// nested array the same length as its English counterpart), so id-only
// uses (sitemap, generateStaticParams, "how many service products" counts)
// read this one regardless of locale.
export const SERVICE_PRODUCTS: readonly RawServiceProduct[] = RAW_EN.products;
export const SP_BY_ID: Record<string, RawServiceProduct> = Object.fromEntries(SERVICE_PRODUCTS.map((p) => [p.id, p]));
const SP_BY_ID_KO: Record<string, RawServiceProduct> = Object.fromEntries(RAW_KO.products.map((p) => [p.id, p]));
export const SP_HOME_FEATURED: readonly string[] = RAW_EN.homeFeatured;

export function spSlug(id: string): string {
  return SP_SLUG[id] ?? id;
}

// The one lookup every component/page actually renders through — resolves
// an id to the product record in the CALLER's locale. Components receive
// this already-resolved record and render every field as-is (no more
// per-field `en ? x.en : x.ko` branching), since there's nothing left to
// branch on: the string IS the right language already.
export function spProduct(id: string, locale: Locale): RawServiceProduct | undefined {
  return (locale === "ko" ? SP_BY_ID_KO : SP_BY_ID)[id];
}

export function spByIdOrSlug(slugOrId: string, locale: Locale): RawServiceProduct | undefined {
  return spProduct(slugOrId, locale) ?? spProduct(SP_BY_SLUG[slugOrId] ?? "", locale);
}

// `live:true` = sellable today, link straight to the gig; absent (the five
// gigs still in Kmong review carry `draft:true` instead) = link to the
// seller page until Matt confirms the gig is approved — the JSON's own
// `_note` field. Flip to the real `https://kmong.com/gig/<id>` link by
// setting `live:true` in content.wos392.serviceProducts.json once each gig
// clears review; nothing else in this pass needs to change.
export function kmongUrl(p: RawServiceProduct): string {
  return p.live ? `https://kmong.com/gig/${p.id}` : KMONG_SELLER;
}

// Not a products.json field — the handoff ships cover images as loose
// files (media/service/<gig>.webp for 8 of the 11), served from this repo
// at /site/media/service/<gig>.webp (next.config.ts's images.localPatterns
// only allows /site/**). `img:false` (902757/902797/902800) means the gig
// has no cover yet — spCover returns null and ServiceProductCard/the post
// hero render the labelled placeholder instead (same `.spc-ph` convention
// snippets/service-products-render.js uses).
export function spCover(p: RawServiceProduct): string | null {
  return p.img ? `/site/media/service/${p.id}.webp` : null;
}
