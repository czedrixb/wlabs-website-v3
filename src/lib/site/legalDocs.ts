import { brandizeText, DEFAULT_BRAND, type Brand } from "@/lib/site/brand";
import { LEGAL_DOCS, type LegalDoc, type LegalDocId, type LegalBlock, type LegalSection } from "@/lib/site/content";
import type { Bilingual } from "@/lib/site/content";

// WOS-366: brand-aware legal documents. Kept separate from content.ts rather
// than threading brand through LEGAL_DOCS itself — that 691-line file has
// module-load throws (railStr(), insertAfterHeadingEn()) composing LEGAL_DOCS
// from a harvested-data table, and this stays zero-risk to it.
//
// Both §9 (terms) and §10 (privacy) "Contact" sections name the company but
// no channel today — this adds one contact-email line to that section for
// BOTH brands (not just UEducation), since the gap exists for W Labs too and
// the fix is identical content, not a substitution. That's a deliberate,
// narrow exception to brandizeText's "W Labs output stays byte-identical"
// guarantee, scoped to these two legal pages only.

function brandizeBilingual(brand: Brand, b: Bilingual): Bilingual {
  return { ko: brandizeText(brand, b.ko), en: brandizeText(brand, b.en) };
}

function brandizeBlock(brand: Brand, block: LegalBlock): LegalBlock {
  if (block.kind === "ul") {
    return { kind: "ul", items: block.items.map((item) => brandizeBilingual(brand, item)) };
  }
  return { ...block, text: brandizeBilingual(brand, block.text) };
}

function contactEmailBlock(brand: Brand): LegalBlock {
  return {
    kind: "p",
    text: { ko: `이메일: ${brand.contactEmail}`, en: `Email: ${brand.contactEmail}` },
  };
}

function brandizeSection(brand: Brand, section: LegalSection): LegalSection {
  const blocks = section.blocks.map((b) => brandizeBlock(brand, b));
  if (section.heading.en === "Contact") blocks.push(contactEmailBlock(brand));
  return { heading: brandizeBilingual(brand, section.heading), blocks };
}

function brandizeLegalDoc(brand: Brand, doc: LegalDoc): LegalDoc {
  return {
    ...doc,
    title: brandizeBilingual(brand, doc.title),
    lead: doc.lead.map((l) => brandizeBilingual(brand, l)),
    sections: doc.sections.map((s) => brandizeSection(brand, s)),
  };
}

const cache = new Map<string, Record<LegalDocId, LegalDoc>>();

/**
 * LEGAL_DOCS rewritten for `brand`. Computed once per brand per server
 * process (two documents, ~10 sections) and cached — not re-derived on
 * every request.
 */
export function legalDocsFor(brand: Brand): Record<LegalDocId, LegalDoc> {
  const cached = cache.get(brand.id);
  if (cached) return cached;

  const result = Object.fromEntries(
    Object.entries(LEGAL_DOCS).map(([id, doc]) => [id, brandizeLegalDoc(brand, doc)]),
  ) as Record<LegalDocId, LegalDoc>;
  cache.set(brand.id, result);
  return result;
}

// Re-exported so callers only need one import for both the default-brand
// identity check and the lookup itself, if ever needed.
export { DEFAULT_BRAND };
