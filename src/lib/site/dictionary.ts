import type { Locale } from "@/lib/locale";
import { V3_STRINGS } from "./dictionary.generated";
import { V3_CONTENT } from "./content.generated";
import { TEAM } from "./content";
import { DUNS_NUMBER } from "./duns";

// The site chrome + Home dictionary — extends the STRINGS/t(locale) pattern
// already used for the blog (src/lib/strings.ts) with namespaces matching
// the components that consume them. Every value here must stay plain,
// JSON-serializable data (no functions): nine of the components that read
// this are 'use client' (Header, Masthead, TabBar, LangToggle, Hero,
// ProofBand, Faq, Field, SpectrogramStack), so whatever this returns has to
// cross the server/client boundary as a prop.
//
// Source strings live in dictionary.generated.ts, harvested from the v3
// design repo by scripts/extract-v3-dictionary.mjs against two manifests —
// scripts/v3-dictionary-manifest.mjs (WOS-331: chrome + Home's hero/proof/
// band/faq) and scripts/v3-content-manifest.mjs (WOS-332: Work/Company
// panels, product/project detail pages, Home's project-strip/company-
// teaser). This file composes those raw pairs into the shapes components
// actually use — parsing the two markup-bearing headings, building the
// proof-band counter template, and cross-referencing a couple of strings
// that repeat verbatim elsewhere in v3 (Band's "서비스" eyebrow is the same
// string as the nav's segServices; Faq's two CTAs reuse Band's) rather than
// harvesting duplicate keys for them.

type Heading = { lead: string; accent: string; tail: string };

// heroH1/ch2h/ch3h are the only three v3 strings that carry markup — a
// <br> plus a <span class="accent"> sitting mid-sentence in both languages
// (see dictionary.generated.ts). Splitting them into a 3-slot shape here
// means the components that render them never need
// dangerouslySetInnerHTML.
// No `s` (dotAll) flag: every heading is one line in the source, and the
// project's ES2017 target doesn't allow that flag's syntax anyway.
const HEADING_RE = /^(.*?)<br>\s*<span class="accent">(.*?)<\/span>(.*)$/;

function parseHeading(html: string): Heading {
  const m = HEADING_RE.exec(html);
  if (!m) {
    throw new Error(`Dictionary heading isn't in the expected lead/<br>/accent/tail shape: "${html}"`);
  }
  const [, lead, accent, tail] = m;
  // tail is intentionally NOT trimmed — English's tail starts with the
  // space "then choose" needs before " the technology.".
  return { lead: lead.trim(), accent: accent.trim(), tail };
}

type RcNote = { lead: string; privacy: string; mid: string; terms: string; tail: string };

// contact.rcNote (WOS-334) is the fourth markup-bearing v3 string — two
// <a href="https://policies.google.com/..."> links sitting mid-sentence in
// both languages. Same reasoning as parseHeading above: split into a
// 5-slot shape so ContactForm.tsx renders real <a> elements instead of
// reaching for dangerouslySetInnerHTML. The two hrefs are fixed in the v3
// source, so they aren't part of the parsed shape.
const RC_NOTE_RE =
  /^(.*?)<a href="https:\/\/policies\.google\.com\/privacy"[^>]*>(.*?)<\/a>(.*?)<a href="https:\/\/policies\.google\.com\/terms"[^>]*>(.*?)<\/a>(.*)$/;

function parseRcNote(html: string): RcNote {
  const m = RC_NOTE_RE.exec(html);
  if (!m) {
    throw new Error(`Dictionary rcNote isn't in the expected lead/privacy-link/mid/terms-link/tail shape: "${html}"`);
  }
  const [, lead, privacy, mid, terms, tail] = m;
  return { lead, privacy, mid, terms, tail };
}

// v3 leaves a few strings untranslated by design (proof3b/proof4b's
// "Verified"/"Approved" render in English in the Korean page too — see
// dictionary.generated.ts — and ProofBand's animateRoll only scrambles
// ASCII, so this isn't incidental). These two aria-labels follow the same
// convention for symmetry (Hero.tsx's outer <div className="story">
// and the node-tips placeholder), but v3 never dictionary-ized them at all
// (no data-i on either element) — there's no source key to harvest, so
// they're literals here instead of coming from dictionary.generated.ts.
const STORY_ARIA_LABEL = "Intelligence in motion";

// WOS-341: v3 baked the headcount into prose at harvest time ("23 people"/
// "23명" — nav's subTeam, the story rail's team milestone, FAQ a4/a5).
// The roster now diverges from that harvest (see content.ts's WOS-341
// amendments), so re-derive those counts from TEAM.length. Scoped to the
// exact "23 people"/"23명" fragments — the strings' other numerals are
// years, which this leaves alone.
function fixTeamCount(s: string): string {
  return s.replace(/23 people/g, `${TEAM.length} people`).replace(/23명/g, `${TEAM.length}명`);
}

// WOS-364: the v3 harvest predates the move to Suwon ("Seoul"/"서울" in the
// footer legal line, the company teaser, three FAQ answers and the story
// lead). Applied per-key rather than across the whole dictionary so a future
// harvested string that legitimately names Seoul isn't silently rewritten.
function fixLocation(s: string): string {
  return s.replace(/Seoul/g, "Suwon").replace(/서울/g, "수원");
}

// WOS-373: the D-U-N-S number is now confirmed (seal + D&B profile PDF
// received 2026-11-05) — replace the placeholder clause the harvest left in
// place with the real number. Scoped to this one phrase, same convention as
// fixLocation/fixTeamCount above.
function fixDunsNumber(s: string): string {
  return s
    .replace("D-U-N-S® 번호는 확인 후 게재", "D-U-N-S® 696568010")
    .replace("D-U-N-S® number to be added once confirmed", "D-U-N-S® 696568010");
}

// WOS-383: the harvest predates the SkinArch → UNDULIX rename (product pages,
// routes and ids stay "skinarch" — only visible copy changes, see content.ts's
// PRODUCTS override). "SkinArch" turns up in nine harvested strings across
// five namespaces (nav subtitle, two FAQ entries, the Work panel's RUO note,
// the Company teaser and its 2026 timeline paragraph, the Contact tuner's
// product name and RUO note, and the Home story rail's 2026 milestone) —
// scoped to the literal word, same convention as fixLocation/fixTeamCount, so
// a future harvested string that legitimately names the old SkinArch history
// isn't silently rewritten everywhere.
function fixSkinArch(s: string): string {
  return s.replace(/SkinArch/g, "UNDULIX");
}

function build(locale: Locale) {
  const v3 = V3_STRINGS[locale];

  return {
    chrome: {
      ...v3.chrome,
      subTeam: fixTeamCount(v3.chrome.subTeam),
      // WOS-383: the Work nav dropdown's product subtitle ("SkinArch · WIZ
      // · BrainArch").
      subProducts: fixSkinArch(v3.chrome.subProducts),
      // WOS-364: the footer's business-registration line named Seoul.
      // WOS-373: and now reveals the confirmed D-U-N-S number in place of
      // the harvest's placeholder clause.
      legalAddr: fixDunsNumber(fixLocation(v3.chrome.legalAddr)),
      // WOS-373: the D-U-N-S Registered / Science Exchange Verified Supplier
      // trust badges (TrustBadges.tsx). No v3 source for either string —
      // v3 never had this affordance — so these are hand-authored literals,
      // same convention as STORY_ARIA_LABEL and insights.langToKo above.
      trustBadgesLabel: locale === "ko" ? "인증 및 신뢰 배지" : "Certifications & trust badges",
      // WOS-380: the badge and the footer legal-line number both now open
      // the W Labs D&B Business Directory profile — dunsBadgeAlt reworded
      // from the retired "D&B lookup page" fallback, and dunsNumberLinkLabel
      // added for the new legal-line anchor (Footer.tsx's linkDuns()).
      dunsBadgeAlt:
        locale === "ko"
          ? "D-U-N-S® Registered 배지 — 새 탭에서 W Labs D&B 프로필 열기"
          : "D-U-N-S® Registered badge — opens W Labs' D&B profile in a new tab",
      dunsNumberLinkLabel:
        locale === "ko"
          ? `D-U-N-S® ${DUNS_NUMBER} — 새 탭에서 W Labs D&B 프로필 열기`
          : `D-U-N-S® ${DUNS_NUMBER} — opens W Labs' D&B profile in a new tab`,
      seBadgeAlt:
        locale === "ko"
          ? "Science Exchange Verified Supplier 배지 — 새 탭에서 W Labs 공급업체 페이지 열기"
          : "Science Exchange Verified Supplier badge — opens W Labs' supplier page in a new tab",
      // WOS-381: Company › Certifications nav entries (tab, header dropdown,
      // footer). v3 db24915 ships these English in both locales (no Korean
      // source to harvest) — Korean below is a provisional translation
      // written for this pass, not Joseph's official copy; reconcile against
      // his translation when it lands.
      certs: locale === "ko" ? "인증 현황" : "Certifications",
      subCerts: locale === "ko" ? "등록 정보와 인증서" : "Registrations and certificates",
      // WOS-392: Work's Services and Products tabs merge into one Service
      // Products tab (the handoff's "Work menu item", snippets/markup.html).
      // No v3 source for either string — same hand-authored-literal
      // convention as certs/subCerts above (provisional Korean, not
      // Joseph's official copy).
      segServiceProducts: locale === "ko" ? "서비스 상품" : "Service Products",
      subServiceProducts: locale === "ko" ? "11개의 고정 범위 패키지" : "11 fixed-scope packages",
    },
    home: {
      ...v3.home,
      heading1: parseHeading(v3.home.heroH1),
      heading2: parseHeading(v3.home.ch2h),
      heading3: parseHeading(v3.home.ch3h),
      // WOS-364: the company teaser's lead sentence named Seoul.
      coLead: fixLocation(v3.home.coLead),
      ctaDiscuss: v3.chrome.ctaDiscuss,
      storyAriaLabel: STORY_ARIA_LABEL,
      // Company teaser's second link ("회사 연혁 보기") is the same string as
      // Faq's ctaHistory CTA — reused rather than harvested twice, same
      // convention as band.eyebrow above.
      ctaHistory: v3.faq.ctaHistory,
      // WOS-336: Home's products preview reuses the Work products panel's
      // price/footer strings (v3 points both surfaces at the same
      // priceAsk/monthly/productPage keys) — cross-referenced, not
      // harvested twice.
      priceAsk: v3.work.priceAsk,
      monthly: v3.work.monthly,
      productPage: v3.work.productPage,
    },
    proof: {
      ...v3.proof,
      // ProofBand.tsx counter-fragment fix (plan Step 5): v3's own source
      // glues an animated <b>{year}</b> counter to a sentence fragment in
      // DOM order, which only reads correctly in Korean word order — the
      // EN fragment ("Delivering client work continuously since") needs
      // the year AFTER it, not before. "{year}" is a literal marker
      // WOS-336: the caption under the big animated "2022" counter — v3's
      // own proof2 string, used verbatim in both languages (the year lives
      // in the <b data-count> above it, not in this sentence).
      stat2: v3.proof.stat2Template,
      // WOS-381: the "Trusted and verified" trust strip appended to the dark
      // proof band (TrustStrip.tsx). English from v3 db24915's string table;
      // Korean is a provisional translation for this pass, not Joseph's
      // official copy — same caveat as chrome.certs above.
      trustEyebrow: locale === "ko" ? "신뢰와 검증" : "Trusted and verified",
      trustH:
        locale === "ko"
          ? "우리 말이 아니라 증거로 증명합니다."
          : "Proof that doesn’t rest on our word.",
      trustP:
        locale === "ko"
          ? "대부분의 팀은 W Labs를 처음 만납니다. 그래서 독립된 기관들이 대신 검증을 마쳤습니다. Science Exchange는 연구 기관이 계약할 수 있는 공급업체로 저희를 검증했고, Dun & Bradstreet는 저희 사업자 등록을 확인했습니다. 이는 구매팀이 처음부터 새로 시작해야 했을 공급업체 등록 절차를 단축해 줍니다. 국내에서는 기업부설연구소로 정부 인정을 받았고, 벤처기업으로 확인받았습니다."
          : "Most teams meet W Labs for the first time, so independent bodies have done the checking for them. Science Exchange has vetted us as a supplier research organisations can contract through, and Dun & Bradstreet has verified our business registration, which shortens the vendor onboarding a procurement team would otherwise start from scratch. In Korea, our R&D centre is government-recognised and we are a certified venture enterprise.",
      trustLink: locale === "ko" ? "인증 현황 보기" : "See certifications",
    },
    band: {
      ...v3.band,
      // Same string as chrome.segServices ("서비스"/"Services") — Band's
      // eyebrow and its sr-only heading are that nav label reused, not a
      // separate translation.
      eyebrow: v3.chrome.segServices,
    },
    faq: {
      ...v3.faq,
      // Same CTA strings Band already carries ("다섯 가지 방식 보기 →" /
      // "필요한 것부터 찾아보기") — reused rather than harvested twice.
      ctaSeeAll: v3.band.ctaSeeAll,
      ctaFind: v3.band.ctaFind,
      // WOS-364: "AI-first software development company in Seoul".
      a1: fixLocation(v3.faq.a1),
      // WOS-341: both answers state the headcount in prose. WOS-364: both
      // also name Seoul — composed with fixTeamCount rather than replacing
      // it.
      a4: fixLocation(fixTeamCount(v3.faq.a4)),
      a5: fixLocation(fixTeamCount(v3.faq.a5)),
      // WOS-383: "Are SkinArch and BrainArch medical devices?" / its answer —
      // shown on both FAQ surfaces (Home's 4-item set and Contact's 8-item
      // inquiry set, see Faq.tsx's header comment).
      q3: fixSkinArch(v3.faq.q3),
      a3: fixSkinArch(v3.faq.a3),
    },
    // WOS-332: Work/Company panels + product/project detail pages. Mostly
    // plain passthroughs — no markup-bearing strings or cross-references in
    // this slice the way home/proof/band/faq have above.
    // WOS-383: ruoNote is the one exception, naming SkinArch directly.
    work: { ...v3.work, ruoNote: fixSkinArch(v3.work.ruoNote) },
    company: {
      ...v3.company,
      // WOS-364: the Story panel's founding line named Seoul.
      storyLead: fixLocation(v3.company.storyLead),
      // WOS-383: the company teaser's product list and the 2026 timeline
      // entry ("...in August SkinArch and BrainArch become product lines of
      // their own.") both name SkinArch directly.
      coLead2: fixSkinArch(v3.company.coLead2),
      tl5p: fixSkinArch(v3.company.tl5p),
    },
    // WOS-342: posts are no longer a separate "blog" chip — they carry the
    // same news/notes/research taxonomy as the static articles (Posts.ts's
    // categories field), so the old hand-authored insBlog/insReadPost labels
    // are gone and the whole namespace is a plain passthrough (the single-
    // page strings arrive via scripts/v3-wos342-manifest.mjs).
    insights: {
      ...v3.insights,
      // WOS-346: per-article language-switch labels, shown on an AISEN post
      // when it has a published translation. Each is written in its TARGET
      // language (same convention as the EN/KO toggle's own fixed labels),
      // so both are the same literal in either dictionary — and v3 never had
      // the affordance, so there's no source key to harvest.
      langToKo: "한국어로 보기",
      langToEn: "View in English",
    },
    // WOS-381: the Company › Certifications panel's chrome strings
    // (CertificationsPanel/CertGrid). The registration/certificate data
    // itself lives in certifications.ts (duns.ts convention). Korean below
    // is a provisional translation for this pass, not Joseph's official
    // copy — reconcile when it lands. lightboxClose is the one exception:
    // the insights lightbox's existing (already-localized) label, reused
    // for the same .lbox dialog.
    certifications: {
      certH2: locale === "ko" ? "저희가 아닌, 제3자가 확인했습니다." : "Checked by someone other than us.",
      certLead:
        locale === "ko"
          ? "W Labs가 현재 보유한 등록 정보와 인증서입니다. 발급 기관과 유효 기간을 함께 확인할 수 있습니다."
          : "The registrations and certificates W Labs holds today, each with who issued it and how long it is valid.",
      regH: locale === "ko" ? "등록 정보" : "Registrations",
      certH: locale === "ko" ? "인증서" : "Certificates",
      no: locale === "ko" ? "번호" : "No.",
      issued: locale === "ko" ? "발급일" : "Issued",
      valid: locale === "ko" ? "유효기간" : "Valid until",
      lightboxClose: v3.insights.lightboxClose,
    },
    // WOS-334: the /contact form. rcNote is the one markup-bearing string
    // in this slice — see parseRcNote above.
    contact: {
      ...v3.contact,
      rcNote: parseRcNote(v3.contact.rcNote),
      // WOS-389: email-or-phone copy, from Matt via Karlo's handoff. Korean
      // translation is pending from Joseph — the ticket calls for English
      // in both locales until it lands, so these are literal, not
      // locale-branched like the rest of this file. Swap in a
      // `locale === "ko" ? "…" : "…"` ternary once the KO text arrives.
      contactEitherNote: "Email or phone number: either one is enough.",
      errContact: "Please enter a valid email or phone number.",
    },
    // WOS-336: the sp-tuner resonance finder. Besides the flat per-card
    // copy, the dial options / short forms / first steps are exposed as
    // id-keyed records so SpTuner can look them up by the option ids its
    // data tables use (tunerData.ts) instead of string-assembling key names.
    tuner: {
      ...v3.tuner,
      // WOS-383: the tuner's own product name + RUO note, independent of
      // work.ruoNote/chrome.subProducts above — same harvested sentence,
      // different namespace (SpTuner.tsx, tunerData.ts's nameField: "nmSkin").
      nmSkin: fixSkinArch(v3.tuner.nmSkin),
      ruoNote: fixSkinArch(v3.tuner.ruoNote),
      optionLabels: {
        // WOS-389: "기타/Other", from Matt — already final copy, no
        // translation pending (unlike contactEitherNote/errContact above).
        other: locale === "ko" ? "기타" : "Other",
        ai: v3.tuner.o_ai,
        software: v3.tuner.o_software,
        imaging: v3.tuner.o_imaging,
        interface: v3.tuner.o_interface,
        modernise: v3.tuner.o_modernise,
        idea: v3.tuner.o_idea,
        spec: v3.tuner.o_spec,
        prototype: v3.tuner.o_prototype,
        production: v3.tuner.o_production,
        exploring: v3.tuner.o_exploring,
        quarter: v3.tuner.o_quarter,
        urgent: v3.tuner.o_urgent,
      },
      optionShorts: {
        other: locale === "ko" ? "기타" : "Other",
        ai: v3.tuner.s_ai,
        software: v3.tuner.s_software,
        imaging: v3.tuner.s_imaging,
        interface: v3.tuner.s_interface,
        modernise: v3.tuner.s_modernise,
        idea: v3.tuner.s_idea,
        spec: v3.tuner.s_spec,
        prototype: v3.tuner.s_prototype,
        production: v3.tuner.s_production,
        exploring: v3.tuner.s_exploring,
        quarter: v3.tuner.s_quarter,
        urgent: v3.tuner.s_urgent,
      },
      steps: {
        define: v3.tuner.step_define,
        workshop: v3.tuner.step_workshop,
        prototype: v3.tuner.step_prototype,
        build: v3.tuner.step_build,
        review: v3.tuner.step_review,
        migration: v3.tuner.step_migration,
      },
    },
    // WOS-336: the company reading-log rail. Entry text is joined onto the
    // structural rows in content.ts (RAIL_ENTRIES); this slice carries the
    // rail's own chrome (scrubber, pills, counters, rule aside, chips).
    // WOS-341: the team milestone's title carries the headcount.
    // WOS-383: the rail's own 2026 milestone (ruo/skinH/plineH/m2026P) names
    // SkinArch too — StoryRail.tsx's Home surface, independent of (and
    // byte-identical in source to) company.tl5p above.
    rail: {
      ...v3.rail,
      teamH: fixTeamCount(v3.rail.teamH),
      ruo: fixSkinArch(v3.rail.ruo),
      skinH: fixSkinArch(v3.rail.skinH),
      plineH: fixSkinArch(v3.rail.plineH),
      m2026P: fixSkinArch(v3.rail.m2026P),
    },
    // WOS-336: /search. The result-group labels come from v3's `KIND`
    // table (content.generated.ts), resolved per locale here so
    // SearchClient gets one flat strings slice.
    search: {
      ...v3.search,
      kinds: {
        ...(Object.fromEntries(
          Object.entries(V3_CONTENT.searchKinds).map(([kind, [en, ko]]) => [
            kind,
            locale === "en" ? en : ko,
          ]),
        ) as Record<keyof typeof V3_CONTENT.searchKinds, string>),
        // WOS-381: the certifications result group. v3 db24915 adds it to
        // its own KIND table as ['Certifications','Certifications'] — English
        // in both locales there — but content.generated.ts predates that
        // commit and is a harvest artifact ("do not hand-edit"), so the key
        // is composed here instead, following every other kind's per-locale
        // pattern rather than v3's flat one (provisional Korean, see
        // chrome.certs above).
        cert: locale === "ko" ? "인증 현황" : "Certifications",
        // WOS-392: the 11 fixed-scope service packages' own search-result group,
        // same provisional-Korean convention as chrome.certs above (not
        // Joseph's official copy — this label isn't held for the
        // translator pass the way the product records themselves are,
        // since it's UI chrome, not WOS-391's body copy).
        serviceProduct: locale === "ko" ? "서비스 상품" : "Service products",
      },
    },
    // WOS-336: the #sheet contact slide-over. Its form reuses the /contact
    // form's field labels, validation and status strings verbatim (v3's own
    // sheet markup points at the same fTopic/fEmail/errEmail/consent2/send
    // keys) — cross-referenced rather than harvested twice, same convention
    // as band.eyebrow above.
    sheet: {
      ...v3.sheet,
      fTopic: v3.contact.fTopic,
      fEmail: v3.contact.fEmail,
      errEmail: v3.contact.errEmail,
      errTopic: v3.contact.errTopic,
      consent2: v3.contact.consent2,
      send: v3.contact.send,
      sending: v3.contact.sending,
      sent: v3.contact.sent,
      failed: v3.contact.failed,
      invalid: v3.contact.invalid,
      needConsent: v3.contact.needConsent,
      toastOkT: v3.contact.toastOkT,
      toastOk: v3.contact.toastOk,
      toastInvalidT: v3.contact.toastInvalidT,
      toastFailT: v3.contact.toastFailT,
    },
    // WOS-354: /legal's chrome strings (document body copy itself is
    // content.ts's LEGAL_DOCS, not here — same split as rail above).
    legal: v3.legal,
  };
}

export type SiteStrings = ReturnType<typeof build>;

export const SITE_STRINGS: Record<Locale, SiteStrings> = {
  ko: build("ko"),
  en: build("en"),
};

export function siteT(locale: Locale): SiteStrings {
  return SITE_STRINGS[locale];
}
