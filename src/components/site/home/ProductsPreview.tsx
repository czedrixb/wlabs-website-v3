import Link from "next/link";
import type { Locale } from "@/lib/locale";
import { withLocale } from "@/lib/locale";
import type { SiteStrings } from "@/lib/site/dictionary";
import { PRODUCTS, HOME_PRODUCT_ORDER } from "@/lib/site/content";

type Props = { locale: Locale; s: SiteStrings["home"] };

// WOS-336/WOS-383: Home's products 3-card preview (v3 index.html:2313-2342,
// now the handoff's after-home-products.jpg) — UNDULIX / Willy / 우리家 with
// the real product capture in the art slot, tag + Research-use-only/In-
// development badges and the price/subscription foot, plus a "See all
// products →" link under the cards (ProjectStrip.tsx's "See all projects"
// link, same .sp-ctas pattern). WIZ Assistant and BrainArch stay Work-only
// (HOME_PRODUCT_ORDER, content.ts) per the README.
//
// v3 ships the captures inline (`SP_SHOT`, theme8) and applies each as a
// `--shot` custom property that `.sp-shot` paints `center/cover` into a
// 16:10 slot; cardImage (content.wos383.ts's WOS383_IMAGES) is the same
// convention carried onto the product record, so the slot is rendered
// directly with the class + property instead of being injected by a script.
//
// seeAllProducts has no v3 source — new UI chrome from the handoff, same
// convention as this file's own existing literals (every card string below
// was already a hand-authored pair, not a dictionary key, before this pass).
const T = { seeAllProducts: { en: "See all products", ko: "모든 제품 보기" } };

export function ProductsPreview({ locale, s }: Props) {
  const en = locale === "en";

  return (
    <div className="section wrap" style={{ paddingTop: 0 }}>
      <div className="section-head">
        <div>
          <span className="eyebrow">{s.prodEyebrow}</span>
          <h2 style={{ marginTop: 12 }}>{s.prodH2}</h2>
        </div>
        <p className="lead">{s.prodLead}</p>
      </div>
      <div className="cards">
        {HOME_PRODUCT_ORDER.map((id) => {
          const product = PRODUCTS[id];
          const href = withLocale(`/products/${id}`, locale);
          return (
            <article className="card" key={id}>
              <div
                className="art sp-shot"
                aria-hidden="true"
                style={{ "--shot": `url(${product.cardImage})` } as React.CSSProperties}
              />
              <div className="tag">
                <span>{product.cat.en}</span>
                {product.ruo && <span className="ruo">Research use only</span>}
                {product.dev && <span className="ruo chip-dev">In development</span>}
              </div>
              <h3>
                <Link href={href}>{product.name}</Link>
              </h3>
              <p>{en ? product.homeBlurb!.en : product.homeBlurb!.ko}</p>
              <div className="foot">
                <span className="small">
                  {product.priceKey === "dev" ? "In development" : product.priceKey === "monthly" ? s.monthly : s.priceAsk}
                </span>
                <Link className="link" href={href}>
                  <span>{s.productPage}</span> →
                </Link>
              </div>
            </article>
          );
        })}
      </div>
      <div className="sp-ctas">
        <Link className="link" href={withLocale("/work/products", locale)}>
          {en ? T.seeAllProducts.en : T.seeAllProducts.ko} →
        </Link>
      </div>
    </div>
  );
}
