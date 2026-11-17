import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { Locale } from "@/lib/locale";
import { resolveLocale } from "@/lib/locale";
import { siteT } from "@/lib/site/dictionary";
import { siteMetadata } from "@/lib/site/metadata";
import { dictionaryShare } from "@/lib/site/share";
import { RAIL_ENTRIES } from "@/lib/site/content";
import { getInsightEntries } from "@/lib/site/insightsIndex";
import { siteBrand } from "@/lib/site/brand.server";
import { TeamGrid } from "@/components/site/company/TeamGrid";
import { InsightsList, type InsightListItem } from "@/components/site/company/InsightsList";
import { StoryTimeline } from "@/components/site/company/StoryTimeline";
import { StoryRail, type ResolvedRailEntry } from "@/components/site/company/StoryRail";
import { CertificationsPanel } from "@/components/site/company/CertificationsPanel";
import { CtaPanel } from "@/components/site/modules/CtaPanel";
import { TrustBadges } from "@/components/site/chrome/TrustBadges";

type Props = { params: Promise<{ locale: string; panel: string }> };

const PANEL_KEYS = ["story", "team", "certifications", "insights"] as const;
type PanelKey = (typeof PANEL_KEYS)[number];

// WOS-375: the three panels are separately indexed, separately sitemapped
// URLs — before this table they all shared company.coH1/coLead2, so search
// results showed three identical titles/descriptions for story/team/
// insights (textbook SERP cannibalisation). No new copy: every string below
// already exists for its own reason (chrome.* are the panel's own nav/SegNav
// label, company.storyH2/storyLead and insights.insH2/insLead are the
// panel's own visible section head). team has no dedicated H2 of its own,
// so its title composes chrome.team with the shared company.coH1 instead of
// reusing another panel's string outright. The visible <h1> in
// company/layout.tsx stays company.coH1 for all three — a <title> is
// allowed to differ from the H1, and should here.
const PANEL_META: Record<
  PanelKey,
  { title: (s: ReturnType<typeof siteT>) => string; description: (s: ReturnType<typeof siteT>) => string }
> = {
  story: { title: (s) => s.company.storyH2, description: (s) => s.company.storyLead },
  team: { title: (s) => `${s.chrome.team} — ${s.company.coH1}`, description: (s) => s.company.teamLead },
  // WOS-381: same convention — the panel's own visible section head.
  certifications: {
    title: (s) => s.certifications.certH2,
    description: (s) => s.certifications.certLead,
  },
  insights: { title: (s) => s.insights.insH2, description: (s) => s.insights.insLead },
};

// Matches src/lib/cachedPosts.ts's own unstable_cache TTL — the insights
// panel's posts can be up to 60s stale, same as the old /blog listing was.
//
// WOS-378: generateStaticParams below really does prerender all three
// panels again — confirmed against .next/prerender-manifest.json. WOS-366's
// SiteChrome calling headers() for per-host brand resolution had silently
// defeated it (a headers() call anywhere in the render tree opts the whole
// route group out of static generation); the story branch's own getBrand()
// call below did too. Both now read the build-time siteBrand constant
// instead (see brand.server.ts) — safe here because every UEducation-host
// request is rewritten/redirected to the legacy snapshot before it ever
// reaches this route (next.config.ts), so brand can only ever be W Labs in
// production. Reintroducing headers()/getBrand() anywhere in this tree
// silently re-breaks static generation — re-check the manifest if you do.
export const revalidate = 60;

export function generateStaticParams() {
  return PANEL_KEYS.flatMap((panel) => [
    { locale: "ko", panel },
    { locale: "en", panel },
  ]);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: localeParam, panel } = await params;
  const locale = resolveLocale(localeParam);
  if (!PANEL_KEYS.includes(panel as PanelKey)) return {};
  const key = panel as PanelKey;
  const meta = PANEL_META[key];
  const s = siteT(locale);
  return siteMetadata({
    locale,
    path: `/company/${panel}`,
    title: meta.title(s),
    description: meta.description(s),
    share: dictionaryShare(meta.title, meta.description),
  });
}

// Company's three segmented panels. `story` opens with the interactive
// sp-rail "reading log" (WOS-336 — the piece WOS-332's plan deferred),
// followed by the prose intro, the 5-entry timeline, values and the
// partnership CTA — the same coexistence v3's #panel-story has
// (index.html:2525-2640). `team`/`insights` are fully ported.
export default async function CompanyPanelPage({ params }: Props) {
  const { locale: localeParam, panel } = await params;
  const locale: Locale = resolveLocale(localeParam);
  if (!PANEL_KEYS.includes(panel as PanelKey)) notFound();
  const key = panel as PanelKey;

  const s = siteT(locale);
  const { chrome, company } = s;

  const timelineItems = [
    { year: "2022", heading: company.tl1h, body: company.tl1p },
    { year: "2023", heading: company.tl2h, body: company.tl2p },
    { year: "2024", heading: company.tl3h, body: company.tl3p },
    { year: "2025", heading: company.tl4h, body: company.tl4p },
    { year: "2026", heading: company.tl5h, body: company.tl5p },
  ];
  const values = [
    { h: company.v1h, p: company.v1p },
    { h: company.v2h, p: company.v2p },
    { h: company.v3h, p: company.v3p },
    { h: company.v4h, p: company.v4p },
  ];
  const railEntries: ResolvedRailEntry[] = RAIL_ENTRIES.map((e) => ({
    id: e.id,
    type: e.type,
    t: e.t,
    ...(e.total !== undefined ? { total: e.total } : {}),
    datetime: e.datetime,
    dateLabel: e.dateLabel,
    circa: e.circa,
    title: locale === "en" ? e.title.en : e.title.ko,
    ...(e.meta ? { meta: locale === "en" ? e.meta.en : e.meta.ko } : {}),
    para: locale === "en" ? e.para.en : e.para.ko,
    ...(e.enote ? { enote: locale === "en" ? e.enote.en : e.enote.ko, enoteRuo: e.enoteRuo } : {}),
    ...(e.breakLine ? { breakLine: e.breakLine } : {}),
    ...(e.link ? { link: e.link } : {}),
  }));
  // WOS-342/WOS-346: one newest-first union of the AISEN posts in this
  // locale and the CMS posts (insightsIndex.ts resolves the interleave, the
  // untagged→notes default and the outage fallbacks). Entries arrive already
  // locale-resolved — AISEN content is per-locale, so the pick() step moved
  // into the index.
  // WOS-373: D-U-N-S / Science Exchange trust badges, W Labs brand only —
  // only fetched for the branch that renders them, same as insightItems
  // below being scoped to its own branch.
  const brand = key === "story" ? siteBrand : null;

  let insightItems: InsightListItem[] = [];
  if (key === "insights") {
    const entries = await getInsightEntries(locale);
    insightItems = entries.map((e) => ({
      slug: e.slug,
      dateLabel: e.dateLabel,
      datetime: e.datetime,
      categories: e.categories,
      title: e.title,
      excerpt: e.excerpt,
      ...(e.shot ? { shot: e.shot } : {}),
    }));
  }

  return (
    <>
      {key === "team" && <TeamGrid locale={locale} s={company} />}

      {/* WOS-381: registrations + certificates. Not brand-gated like the
          story panel's TrustBadges row: every UEducation-host request is
          rewritten off /company/* before it reaches this route (see the
          WOS-378 note above), the same reason the other panels aren't. */}
      {key === "certifications" && <CertificationsPanel locale={locale} s={s} />}

      {key === "insights" && (
        <div className="panel wrap" style={{ paddingBlock: "var(--s3) var(--sec)" }}>
          <div className="section-head" style={{ marginBottom: "var(--s3)" }}>
            <div>
              <span className="eyebrow">{chrome.insights}</span>
              <h2 style={{ marginTop: 12, fontSize: "var(--fs-h2)" }}>{s.insights.insH2}</h2>
            </div>
            <p className="lead" style={{ fontSize: 16 }}>
              {s.insights.insLead}
            </p>
          </div>
          <InsightsList locale={locale} items={insightItems} s={s.insights} />
        </div>
      )}

      {/* WOS-336: story gets no top padding — the rail band follows the
          sticky tab bar directly (the bar's own 10px padding is the gap,
          v3 :1599); the other two panels keep their --s3. */}
      {key === "story" && (
        <div className="panel wrap is-rail-host" id="panel-story" style={{ paddingBlock: "0 var(--sec)" }}>
          <StoryRail s={s.rail} entries={railEntries} />
          <div className="story-intro">
            <div>
              <span className="eyebrow">{company.storyEyebrow}</span>
              <h2 style={{ marginTop: 12, fontSize: "var(--fs-h2)" }}>{company.storyH2}</h2>
            </div>
            <p className="lead">{company.storyLead}</p>
          </div>
          <StoryTimeline items={timelineItems} />
          <div className="values">
            {values.map((v, i) => (
              <article key={i}>
                <span className="pcat">0{i + 1}</span>
                <h3>{v.h}</h3>
                <p>{v.p}</p>
              </article>
            ))}
          </div>
          {/* WOS-373: trust badges, W Labs brand only — see Footer.tsx's
              own brand.id === "wlabs" gate for why (D-U-N-S 696568010 and
              the Science Exchange supplier status identify W Labs Inc.
              specifically, not UEducation). */}
          {brand?.id === "wlabs" && <TrustBadges s={chrome} variant="panel" />}
          <CtaPanel
            locale={locale}
            eyebrow={chrome.partner}
            h2={company.partnerH2}
            h2FontSize={24}
            primary={{ label: company.partnerCta, topic: "partnership" }}
          />
        </div>
      )}
    </>
  );
}
