import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { resolveLocale } from "@/lib/locale";
import { siteT } from "@/lib/site/dictionary";
import { siteMetadata } from "@/lib/site/metadata";
import { dictionaryShare } from "@/lib/site/share";
import { PROJECT_CATS, PROJECTS } from "@/lib/site/content";
import { ProjectGrid } from "@/components/site/work/ProjectGrid";
import { ServiceProductsPanel } from "@/components/site/services/ServiceProductsPanel";

type Props = { params: Promise<{ locale: string; panel: string }> };

const PANEL_KEYS = ["service-products", "cases"] as const;
type PanelKey = (typeof PANEL_KEYS)[number];

// WOS-392: the old "services" and "products" panels — ServiceDetail's 5
// pillars and ProductCard's 5-platform grid — merge into one Service
// Products panel. Both old URLs redirect there rather than 404ing, so
// links Matt (or search engines) already have keep working; ServiceDetail/
// SERVICES and ProductCard stay in the tree, just unreferenced from Work.
const LEGACY_REDIRECTS = { services: "service-products", products: "service-products" } as const;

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
  const { work } = siteT(locale);
  return siteMetadata({
    locale,
    path: `/work/${panel}`,
    title: work.workH1,
    description: work.workLead,
    share: dictionaryShare(
      (s) => s.work.workH1,
      (s) => s.work.workLead,
    ),
  });
}

// Work's two segmented panels — service-products (the 11 fixed-scope
// service packages, plus the 5 existing platforms in their own "Our
// products" row)
// and cases (the shared ProjectGrid, unlimited). Each panel is its own
// route rather than a client-side tab switch (see SegNav's header for
// why), replacing the WOS-314 stub. The shared page-head + SegNav render
// from ../layout.tsx (WOS-336) so the sub-nav survives panel navigation.
export default async function WorkPanelPage({ params }: Props) {
  const { locale: localeParam, panel } = await params;
  const locale = resolveLocale(localeParam);
  if (panel in LEGACY_REDIRECTS) {
    redirect(`/${locale}/work/${LEGACY_REDIRECTS[panel as keyof typeof LEGACY_REDIRECTS]}`);
  }
  if (!PANEL_KEYS.includes(panel as PanelKey)) notFound();
  const key = panel as PanelKey;

  const s = siteT(locale);
  const { home, work } = s;

  return (
    <>
      {key === "service-products" && <ServiceProductsPanel locale={locale} />}

      {key === "cases" && (
        <div className="panel wrap" style={{ paddingBlock: "var(--s3) var(--sec)" }}>
          <ProjectGrid locale={locale} cats={PROJECT_CATS} projects={PROJECTS} filterLabel={home.filterLabel} showStatus />
          <p className="cap" style={{ marginTop: "var(--s2)" }}>
            {work.projNote}
          </p>
        </div>
      )}
    </>
  );
}
