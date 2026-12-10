import Image from "next/image";
import Link from "next/link";
import type { Locale } from "@/lib/locale";
import { withLocale } from "@/lib/locale";
import type { RawServiceProduct } from "@/lib/site/content.wos392";
import { spSlug, spCover } from "@/lib/site/content.wos392";

type Props = { locale: Locale; product: RawServiceProduct; detailsLabel: string; fromLabel: string };

// WOS-392: the Service Products grid card — `.card.spc`, ported from the
// handoff's spCard() (snippets/service-products-render.js). The foot sits
// at `margin-top:auto` (snippets/service-products.css's `.spc .foot`), so
// every card's price/Details row lines up across a row regardless of how
// long its summary runs. `product` arrives already resolved to the
// caller's locale (content.wos392.ts's `spProduct()`), so every field here
// renders as-is — no per-field locale branching.
export function ServiceProductCard({ locale, product, detailsLabel, fromLabel }: Props) {
  const href = withLocale(`/services/${spSlug(product.id)}`, locale);
  const cover = spCover(product);

  return (
    <article className="card spc">
      <Link className="spc-img" href={href} tabIndex={-1} aria-hidden="true">
        {cover ? (
          <Image src={cover} alt="" fill sizes="(min-width: 900px) 33vw, (min-width: 600px) 50vw, 100vw" style={{ objectFit: "cover" }} />
        ) : (
          <span className="spc-ph">{locale === "en" ? `Image · Kmong #${product.id}` : `이미지 · 크몽 #${product.id}`}</span>
        )}
      </Link>
      <div className="tag">
        <span>{product.cat}</span>
        {product.badge && <span className="ruo">{product.badge}</span>}
      </div>
      <h3>
        <Link href={href}>{product.title}</Link>
      </h3>
      <p>{product.sum}</p>
      <div className="chips">
        {product.chips.map((chip) => (
          <span className="chip" key={chip}>
            {chip}
          </span>
        ))}
      </div>
      <div className="foot">
        <span className="small">
          {fromLabel} <b>{product.from}</b>
        </span>
        <Link className="link" href={href}>
          <span>{detailsLabel}</span> →
        </Link>
      </div>
    </article>
  );
}
