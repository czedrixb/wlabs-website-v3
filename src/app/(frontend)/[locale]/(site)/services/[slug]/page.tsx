import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { resolveLocale } from "@/lib/locale";
import { siteMetadata } from "@/lib/site/metadata";
import { SERVICE_PRODUCTS, SP_SLUG, SP_BY_SLUG, spProduct } from "@/lib/site/content.wos392";
import { ServiceProductPost } from "@/components/site/services/ServiceProductPost";

type Props = { params: Promise<{ locale: string; slug: string }> };

// WOS-392: the 11 Kmong service-product posts, one route built from the
// single ServiceProductPost template (handoff item 3). Slugs are authored
// in content.wos392.ts (SP_SLUG), not the handoff's own raw gig numbers —
// see that file's header.
export function generateStaticParams() {
  return SERVICE_PRODUCTS.flatMap((p) => [
    { locale: "ko", slug: SP_SLUG[p.id] ?? p.id },
    { locale: "en", slug: SP_SLUG[p.id] ?? p.id },
  ]);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: localeParam, slug } = await params;
  const locale = resolveLocale(localeParam);
  const id = SP_BY_SLUG[slug] ?? "";
  const product = spProduct(id, locale);
  if (!product) return {};
  const en = spProduct(id, "en");
  const ko = spProduct(id, "ko");
  return siteMetadata({
    locale,
    path: `/services/${slug}`,
    title: product.title,
    description: product.sum,
    share: {
      title: { en: en?.title ?? product.title, ko: ko?.title ?? product.title },
      description: { en: en?.sum ?? product.sum, ko: ko?.sum ?? product.sum },
    },
  });
}

export default async function ServiceProductPage({ params }: Props) {
  const { locale: localeParam, slug } = await params;
  const locale = resolveLocale(localeParam);
  const product = spProduct(SP_BY_SLUG[slug] ?? "", locale);
  if (!product) notFound();

  return <ServiceProductPost locale={locale} product={product} />;
}
