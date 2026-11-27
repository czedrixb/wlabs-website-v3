import Link from "next/link";
import type { Locale } from "@/lib/locale";
import { withLocale } from "@/lib/locale";
import type { SiteStrings } from "@/lib/site/dictionary";
import type { Product } from "@/lib/site/content";

type Props = { locale: Locale; product: Product; s: SiteStrings["work"] };

// Work → Products panel's card — the short teaser, not the full detail
// page (products/[slug], WOS-332 plan's M4). Ported from site/index.html's
// `#panel-products` `.card`s.
//
// WOS-383: five products broke the positional pp1/pp2/pp3 dictionary blurb
// (one per original product, by id) and the `/site/img/${id}.webp` image
// template (Willy ships a different file for the card than the hero) — both
// moved onto the product record itself (content.wos383.ts's cardBlurb/
// cardImage), so this card now reads everything from `product`.
export function ProductCard({ locale, product, s }: Props) {
  const price =
    product.priceKey === "dev"
      ? locale === "en"
        ? "In development"
        : "개발 중"
      : product.priceKey === "monthly"
        ? s.monthly
        : s.priceAsk;

  return (
    <article className="card">
      {/* WOS-336: the product capture, above the tag row — v3 has no art
          slot in this card's own markup either; its `shots()` wiring
          injects one as firstChild with exactly these classes
          (`.sp-shot-made` states the shape a created slot gets). */}
      <div
        className="art sp-shot sp-shot-made"
        aria-hidden="true"
        style={{ "--shot": `url(${product.cardImage})` } as React.CSSProperties}
      />
      <div className="tag">
        <span>{locale === "en" ? product.cat.en : product.cat.ko}</span>
        {product.ruo && <span className="ruo">{locale === "en" ? "Research use only" : "연구용"}</span>}
        {product.dev && <span className="ruo chip-dev">{locale === "en" ? "In development" : "개발 중"}</span>}
      </div>
      <h3>
        <Link href={withLocale(`/products/${product.id}`, locale)}>{product.name}</Link>
      </h3>
      <p>{locale === "en" ? product.cardBlurb.en : product.cardBlurb.ko}</p>
      <div className="chips">
        {/* data-tip + tabIndex opt each chip into the shared glossary
            tooltip (TipboxHost, WOS-336) — chip text IS the CHIP_TIPS term. */}
        {product.teaserChips.map((chip) => (
          <span className="chip" data-tip={chip} tabIndex={0} key={chip}>
            {chip}
          </span>
        ))}
      </div>
      <div className="foot">
        <span className="small">{price}</span>
        <Link className="link" href={withLocale(`/products/${product.id}`, locale)}>
          <span>{s.productPage}</span> →
        </Link>
      </div>
    </article>
  );
}
