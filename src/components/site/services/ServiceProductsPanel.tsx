import Link from "next/link";
import type { Locale } from "@/lib/locale";
import { withLocale } from "@/lib/locale";
import { PRODUCTS, PRODUCT_ORDER } from "@/lib/site/content";
import { SERVICE_PRODUCTS, KMONG_SELLER, spProduct } from "@/lib/site/content.wos392";
import { ServiceProductCard } from "./ServiceProductCard";

type Props = { locale: Locale };

// Hand-authored UI chrome, not a dictionary key — same convention as
// ServiceProductsPreview.tsx (provisional Korean, not Joseph's official
// translation — the per-product body copy below is the real Korean
// translation, content.wos392.ts's spProduct()).
const T = {
  eyebrow: (n: number) => ({ en: `Service products · ${n}`, ko: `서비스 상품 · ${n}` }),
  h2: { en: "Fixed-scope AI builds, priced up front.", ko: "가격을 먼저 알려드리는, 범위가 정해진 AI 개발." },
  lead: {
    en: "Eleven packages built on what we already run. Each one starts from a set price and timeline, and we confirm the scope with you before work begins.",
    ko: "저희가 이미 운영 중인 기술을 바탕으로 만든 11개의 패키지입니다. 각 패키지는 정해진 가격과 일정에서 시작하며, 작업을 시작하기 전에 범위를 함께 확인합니다.",
  },
  alsoOnKmong: { en: "Also on Kmong", ko: "크몽에서도 만나보세요" },
  ourProductsEyebrow: { en: "Our products", ko: "자체 제품" },
  ourProductsH2: { en: "The platforms these packages are built on.", ko: "이 패키지들의 기반이 되는 플랫폼입니다." },
  ourProductsNote: {
    en: "UNDULIX and BrainArch are Research Use Only software. Nothing on this page claims diagnostic, screening or assessment performance. Service package prices are starting prices including VAT; final quotes follow a scope review.",
    ko: "UNDULIX와 BrainArch는 연구용(Research Use Only) 소프트웨어입니다. 이 페이지의 어떤 내용도 진단, 선별 또는 평가 성능을 주장하지 않습니다. 서비스 상품 가격은 VAT를 포함한 시작 가격이며, 최종 견적은 범위 검토 후 확정됩니다.",
  },
  ctaH2: { en: "Not sure which package fits?", ko: "어떤 패키지가 맞는지 잘 모르겠다면?" },
  ctaLead: {
    en: "Tell us what you need to automate. We will point you to a package or scope a custom build.",
    ko: "자동화하고 싶은 업무를 알려주세요. 적합한 패키지를 안내하거나, 맞춤 개발의 범위를 함께 정합니다.",
  },
  browseOnKmong: { en: "Browse on Kmong", ko: "크몽에서 둘러보기" },
  startInquiry: { en: "Start an inquiry", ko: "문의 시작하기" },
  details: { en: "Details", ko: "자세히 보기" },
  from: { en: "From", ko: "시작가" },
};

export function ServiceProductsPanel({ locale }: Props) {
  const en = locale === "en";

  return (
    <div className="panel wrap" style={{ paddingBlock: "var(--s3) var(--sec)" }}>
      <div className="sp-list-head">
        <div className="section-head">
          <span className="eyebrow">{en ? T.eyebrow(SERVICE_PRODUCTS.length).en : T.eyebrow(SERVICE_PRODUCTS.length).ko}</span>
          <h2>{en ? T.h2.en : T.h2.ko}</h2>
          <p className="lead">{en ? T.lead.en : T.lead.ko}</p>
        </div>
        <a className="sp-kmong" href={KMONG_SELLER} target="_blank" rel="noopener">
          <span>{en ? T.alsoOnKmong.en : T.alsoOnKmong.ko}</span>
          <svg className="sp-arr" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M5.5 12.5l7-7M7 5.5h5.5V11" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
      </div>

      <div className="sp-grid">
        {SERVICE_PRODUCTS.map(({ id }) => (
          <ServiceProductCard
            key={id}
            locale={locale}
            product={spProduct(id, locale)!}
            detailsLabel={en ? T.details.en : T.details.ko}
            fromLabel={en ? T.from.en : T.from.ko}
          />
        ))}
      </div>

      {/* WOS-392: "Our products" — the handoff keeps the 5 existing
          platforms reachable from Work, just moved under the Service
          Products grid instead of their own panel (the Services/Products
          tabs this replaces). */}
      <div className="sp-ours">
        <div className="section-head">
          <span className="eyebrow">{en ? T.ourProductsEyebrow.en : T.ourProductsEyebrow.ko}</span>
          <h2>{en ? T.ourProductsH2.en : T.ourProductsH2.ko}</h2>
        </div>
        <div className="sp-ours-row">
          {PRODUCT_ORDER.map((id) => {
            const product = PRODUCTS[id];
            return (
              <article className="card" key={id}>
                {/* Figma's Product component carries an image above the
                    tag/name (the same capture already used on the Work →
                    Products card and the product-page hero) — the
                    handoff's own markup.html snippet for this row omits
                    it, which is how it first shipped without one. */}
                <div
                  className="art sp-shot sp-shot-made"
                  aria-hidden="true"
                  style={{ "--shot": `url(${product.cardImage})` } as React.CSSProperties}
                />
                <div className="tag">
                  <span>{en ? product.cat.en : product.cat.ko}</span>
                </div>
                <h3>
                  <Link href={withLocale(`/products/${id}`, locale)}>
                    <span>{product.name}</span>
                    <svg className="sp-arr" viewBox="0 0 18 18" aria-hidden="true">
                      <path d="M5.5 12.5l7-7M7 5.5h5.5V11" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </Link>
                </h3>
              </article>
            );
          })}
        </div>
        <p className="note" style={{ marginTop: "var(--s3)" }}>
          {en ? T.ourProductsNote.en : T.ourProductsNote.ko}
        </p>
      </div>

      <aside className="prod-cta" style={{ marginTop: "var(--sec)" }}>
        <div>
          <h2>{en ? T.ctaH2.en : T.ctaH2.ko}</h2>
          <p className="lead" style={{ marginTop: 8 }}>
            {en ? T.ctaLead.en : T.ctaLead.ko}
          </p>
        </div>
        <div className="cta">
          <a className="btn btn-ghost" href={KMONG_SELLER} target="_blank" rel="noopener">
            <span>{en ? T.browseOnKmong.en : T.browseOnKmong.ko}</span>
            <svg className="sp-arr" viewBox="0 0 18 18" aria-hidden="true">
              <path d="M5.5 12.5l7-7M7 5.5h5.5V11" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </a>
          <Link className="btn btn-primary" href={withLocale("/contact", locale)} data-contact="ai">
            <span>{en ? T.startInquiry.en : T.startInquiry.ko}</span>
            <svg className="sp-arr" viewBox="0 0 18 18" aria-hidden="true">
              <path d="M5.5 12.5l7-7M7 5.5h5.5V11" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
        </div>
      </aside>
    </div>
  );
}
