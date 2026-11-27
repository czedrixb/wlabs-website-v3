// WOS-383: a product page's promo film, in the "See it" section above the
// four gallery stills. The first <video> on the v3 site — no existing
// component or CSS to extend (docs/qa's WOS-379 findings are the reason this
// stays a plain server component, below the fold, never autoplaying: a
// large above-the-fold media element got mis-picked as the Lighthouse LCP
// candidate there and cost 3.1s of simulated LCP). Renders nothing when this
// product's film is still held for approval — see content.wos383.ts's HELD
// — callers should check `product.media.video` before rendering this at
// all (products/[slug]/page.tsx wraps the whole "See it" section in that
// check), so this component itself never needs a null-media branch.
type Props = {
  src: string;
  poster: string;
  caption: string;
};

export function ProductVideo({ src, poster, caption }: Props) {
  return (
    <figure className="pg-video">
      <video controls preload="metadata" playsInline muted poster={poster}>
        <source src={src} type="video/mp4" />
      </video>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}
