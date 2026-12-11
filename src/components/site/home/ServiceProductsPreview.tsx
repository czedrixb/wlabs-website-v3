import Link from "next/link";
import type { Locale } from "@/lib/locale";
import { withLocale } from "@/lib/locale";
import { SERVICE_PRODUCTS, SP_HOME_FEATURED, spProduct } from "@/lib/site/content.wos392";
import { ServiceProductCard } from "@/components/site/services/ServiceProductCard";
import { SpCarouselDots } from "@/components/site/services/SpCarouselDots";

type Props = { locale: Locale };

// WOS-392 (handoff item 2): Home's Service Products section, replacing
// ProductsPreview — three cards from SP_HOME_FEATURED ("891449", "900771",
// "900778" in content.wos392.serviceProducts.json) plus a "See all 11"
// link. On phones the `.sp-grid` becomes a swipe carousel with dots
// (snippets/markup.html's `.sp-home`, snippets/service-products.css's
// `.sp-home .sp-grid` responsive rules).
//
// UI chrome below (eyebrow/h2/lead/seeAll) is hand-authored, not a
// dictionary key — same convention as ProductsPreview.tsx's own
// seeAllProducts literal. Provisional Korean, not Joseph's official
// translation — same caveat as dictionary.ts's WOS-381 additions.
const T = {
  eyebrow: { en: "Service products", ko: "서비스 상품" },
  h2: { en: "Service products, priced up front.", ko: "가격을 먼저 알려드리는 서비스 상품." },
  lead: {
    en: "Eleven AI and software packages, each starting from a set price and timeline. Start from one, or bring a problem of your own.",
    ko: "가격과 일정이 정해진 11개의 AI·소프트웨어 패키지입니다. 하나를 선택하거나, 직접 해결하고 싶은 문제를 가져오세요.",
  },
  seeAll: (n: number) => ({ en: `See all ${n} service products`, ko: `${n}개 서비스 상품 모두 보기` }),
};

export function ServiceProductsPreview({ locale }: Props) {
  const en = locale === "en";
  const featured = SP_HOME_FEATURED.map((id) => spProduct(id, locale)).filter((p) => p !== undefined);
  const detailsLabel = en ? "Details" : "자세히 보기";
  const fromLabel = en ? "From" : "시작가";

  return (
    // WOS-393: `sp-home` was dropped in the port (markup.html line 5 has
    // it) — the phone swipe-carousel and .sp-see rules are scoped to it,
    // so without it the cards stacked and the dots were dead.
    <div className="section wrap sp-home" style={{ paddingTop: 0 }}>
      <div className="section-head">
        <div>
          <span className="eyebrow">{en ? T.eyebrow.en : T.eyebrow.ko}</span>
          <h2 style={{ marginTop: 12 }}>{en ? T.h2.en : T.h2.ko}</h2>
        </div>
        <p className="lead">{en ? T.lead.en : T.lead.ko}</p>
      </div>
      <div className="sp-grid">
        {featured.map((p) => (
          <ServiceProductCard key={p.id} locale={locale} product={p} detailsLabel={detailsLabel} fromLabel={fromLabel} />
        ))}
      </div>
      <SpCarouselDots count={featured.length} />
      <div className="sp-see">
        <Link className="link" href={withLocale("/work/service-products", locale)}>
          {en ? T.seeAll(SERVICE_PRODUCTS.length).en : T.seeAll(SERVICE_PRODUCTS.length).ko} →
        </Link>
      </div>
    </div>
  );
}
