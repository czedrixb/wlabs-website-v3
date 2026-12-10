import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import Link from "next/link";
import type { Locale } from "@/lib/locale";
import { resolveLocale, withLocale } from "@/lib/locale";
import { PRODUCTS, type ProductId } from "@/lib/site/content";
import { siteMetadata } from "@/lib/site/metadata";
import { ProductGallery } from "@/components/site/work/ProductGallery";
import { ProductVideo } from "@/components/site/work/ProductVideo";
import { StickyCrumbs } from "@/components/site/chrome/StickyCrumbs";

type Props = { params: Promise<{ locale: string; slug: string }> };

const PRODUCT_IDS = Object.keys(PRODUCTS) as ProductId[];

export function generateStaticParams() {
  return PRODUCT_IDS.flatMap((slug) => [
    { locale: "ko", slug },
    { locale: "en", slug },
  ]);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: localeParam, slug } = await params;
  const locale = resolveLocale(localeParam);
  const product = PRODUCTS[slug as ProductId];
  if (!product) return {};
  return siteMetadata({
    locale,
    path: `/products/${slug}`,
    title: product.name,
    description: locale === "en" ? product.lead.en : product.lead.ko,
    // WOS-363: the pairs the lines above collapse, handed over uncollapsed.
    // product.name is one untranslated string in both — joinBilingual() sees
    // that and doesn't repeat it.
    share: { title: { en: product.name, ko: product.name }, description: product.lead },
  });
}

// Every string below is a literal bilingual pair, not a dictionary key —
// v3's own `renderProduct()` (site/index.html:3287) builds this whole page
// by string-templating `bi(en, ko)` calls at runtime rather than marking
// its markup up with `data-i`, so none of this went through the WOS-331/
// WOS-332 dictionary harvest. Transcribed here verbatim for the same
// reason CTA_CARD is a literal in ProjectGrid.tsx.
const T = {
  crumbWork: { en: "Work", ko: "하는 일" },
  // WOS-392: Products merged into Service Products (the crumb now lands on
  // that panel, which carries these 5 platforms in its own "Our products"
  // row) — relabelled to match, same convention as `allProducts` below.
  crumbProducts: { en: "Service Products", ko: "서비스 상품" },
  ruo: { en: "Research use only", ko: "연구용" },
  // WOS-383: Willy's hero chip and CTA — its closing call to action asks
  // about a pilot instead of "Ask about Willy" (README item 4).
  inDevelopment: { en: "In development", ko: "개발 중" },
  askAbout: (name: string) => ({ en: `Ask about ${name}`, ko: `${name} 문의` }),
  askAboutPilot: (name: string) => ({ en: `Ask about a ${name} pilot`, ko: `${name} 파일럿 문의` }),
  allProducts: { en: "All products", ko: "모든 제품" },
  // WOS-383: new product-page sections, in the README's render order.
  overview: { en: "Overview", ko: "개요" },
  aboutName: (name: string) => ({ en: `About ${name}`, ko: `${name} 소개` }),
  whatItDoes: { en: "What it does", ko: "무엇을 하나요" },
  capabilities: { en: "Capabilities", ko: "주요 기능" },
  seeIt: { en: "See it", ko: "실제로 보기" },
  nameInAction: (name: string) => ({ en: `${name} in action`, ko: `${name} 실제 화면` }),
  whyItExists: { en: "Why it exists", ko: "왜 필요한가요" },
  problemsItTakesOn: { en: "The problems it takes on", ko: "해결하는 문제" },
  howItFits: { en: "How it fits", ko: "어떻게 쓰나요" },
  workflowH2: { en: "Your workflow, three steps", ko: "세 단계의 워크플로" },
  gettingStarted: { en: "Getting started", ko: "시작하는 방법" },
  setupH2: { en: "Set-up, simplified", ko: "간단한 도입 절차" },
  whoItsFor: { en: "Who it is for", ko: "누구를 위한가요" },
  goodToKnow: { en: "Good to know", ko: "자주 묻는 질문" },
  faqH2: { en: "Questions worth asking first", ko: "먼저 확인하면 좋은 질문" },
  related: { en: "Related", ko: "관련" },
  whereFrom: { en: "Where this comes from", ko: "이 제품의 배경" },
  wantToSee: (name: string) => ({ en: `Want to see ${name} on your data?`, ko: `내 데이터로 ${name}을 보고 싶다면` }),
  wantToSeeLead: {
    en: "Tell us about your setup and we will come back with the right next step.",
    ko: "환경을 알려 주시면 적절한 다음 단계를 안내드립니다.",
  },
  wantToSeePilot: (name: string) => ({ en: `Want to pilot ${name}?`, ko: `${name} 파일럿을 원하시나요?` }),
  wantToSeePilotLead: {
    en: "Tell us about your team and we will come back with the right next step.",
    ko: "팀 상황을 알려 주시면 적절한 다음 단계를 안내드립니다.",
  },
  // WOS-383: the gallery lightbox's trigger/dialog labels — same convention
  // as projects/[slug]/page.tsx's identical pair for ProjectShotHero.
  expandImage: { en: "View larger", ko: "확대 보기" },
  lightboxClose: { en: "Close", ko: "닫기" },
};

export default async function ProductPage({ params }: Props) {
  const { locale: localeParam, slug } = await params;
  const locale: Locale = resolveLocale(localeParam);
  const en = locale === "en";
  const product = PRODUCTS[slug as ProductId];
  if (!product) notFound();

  const t = <K extends keyof typeof T>(key: K) => (en ? (T[key] as { en: string }).en : (T[key] as { ko: string }).ko);

  return (
    <div className="wrap">
      <StickyCrumbs
        locale={locale}
        items={[
          { href: "/work", label: t("crumbWork") },
          // WOS-392: Products merged into Service Products — the old
          // crumb's second segment now points at the merged panel. Label
          // stays "Products"/"제품": this crumb is about where the reader
          // came from, not a claim about the current tab layout.
          { href: "/work/service-products", label: t("crumbProducts") },
          { label: product.name },
        ]}
      />
      {/* WOS-383: every product hero now gets the handoff's full-bleed
          cover treatment (prod-head-cover, site.css) — unlike the project
          page, every product has an image (including BrainArch, unchanged
          this pass), so there's no plain-layout fallback to keep. */}
      <header className="prod-head prod-head-cover">
        <div style={{ display: "grid", gap: "var(--s2)" }}>
          <div className="tag">
            <span className="eyebrow">{en ? product.cat.en : product.cat.ko}</span>
            {product.ruo && <span className="ruo">{t("ruo")}</span>}
            {product.dev && <span className="ruo chip-dev">{t("inDevelopment")}</span>}
          </div>
          <h1>{product.name}</h1>
          <p className="lead">{en ? product.lead.en : product.lead.ko}</p>
          <div className="cta">
            {/* data-contact preselects the sheet's topic — v3's product
                pages use the product's own topic id (index.html:3578);
                href is the no-JS fallback (WOS-336). WOS-383: Willy's CTA
                asks about a pilot instead. */}
            <Link className="btn btn-primary" href={withLocale("/contact", locale)} data-contact={product.topic}>
              <span>
                {product.dev
                  ? en
                    ? T.askAboutPilot(product.name).en
                    : T.askAboutPilot(product.name).ko
                  : en
                    ? T.askAbout(product.name).en
                    : T.askAbout(product.name).ko}
              </span>
              <span className="arr" aria-hidden="true">
                ↗
              </span>
            </Link>
            <Link className="btn btn-ghost" href={withLocale("/work/service-products", locale)}>
              {t("allProducts")}
            </Link>
          </div>
        </div>
        <div className="prod-visual pvis" aria-hidden="true">
          {/* fill, not width/height: .prod-visual is aspect-ratio-driven
              and its concrete size varies by breakpoint (site.css's
              .prod-visual/.pvis rules) — fill lets it track the container
              instead of the image's own intrinsic size. WOS-383: heroImage,
              not a `/site/img/${id}.webp` template — Willy's hero and card
              are two different files (content.wos383.ts's WOS383_IMAGES). */}
          <Image src={product.heroImage} alt="" fill sizes="(min-width: 744px) 430px, 100vw" style={{ objectFit: "cover" }} />
        </div>
      </header>

      {/* WOS-383: Overview — four paragraphs set the row height, the image
          fills it and is cropped (prod-about-wrap, site.css). No image slot
          when this product's overview capture is held (BrainArch — see
          content.wos383.ts's HELD); the paragraphs still render. */}
      <section className="prod-sec">
        <div className="section-head">
          <span className="eyebrow">{t("overview")}</span>
          <h2>{en ? T.aboutName(product.name).en : T.aboutName(product.name).ko}</h2>
        </div>
        <div className="prod-about-wrap">
          {product.media.overview && (
            <figure className="prod-about-img">
              <Image
                src={product.media.overview.src}
                alt=""
                fill
                sizes="(min-width: 900px) 46vw, 100vw"
                style={{ objectFit: "cover" }}
              />
            </figure>
          )}
          <div className="prod-about">
            {product.about.map((p, i) => (
              <p key={i}>{en ? p.en : p.ko}</p>
            ))}
          </div>
        </div>
      </section>

      <section className="prod-sec">
        <div className="section-head">
          <span className="eyebrow">{t("whatItDoes")}</span>
          <h2>{t("capabilities")}</h2>
        </div>
        <div className="feats">
          {product.feats.map((f, i) => (
            <article className="feat" key={i}>
              <span className="num">0{i + 1}</span>
              <h3>{en ? f.title.en : f.title.ko}</h3>
              <p>{en ? f.body.en : f.body.ko}</p>
            </article>
          ))}
        </div>
      </section>

      {/* WOS-383: See it — the promo video (when cleared) and four
          captioned stills, click-to-zoom. Renders nothing at all when both
          are held (BrainArch today — see content.wos383.ts's HELD and this
          file's ProductVideo/ProductGallery imports). */}
      {(product.media.video || product.media.gallery.length > 0) && (
        <section className="prod-sec">
          <div className="section-head">
            <span className="eyebrow">{t("seeIt")}</span>
            <h2>{en ? T.nameInAction(product.name).en : T.nameInAction(product.name).ko}</h2>
          </div>
          {product.media.video && (
            <ProductVideo src={product.media.video.src} poster={product.media.video.poster} caption={en ? product.media.video.label.en : product.media.video.label.ko} />
          )}
          {product.media.gallery.length > 0 && (
            <ProductGallery
              items={product.media.gallery.map((img, i) => ({
                ...img,
                caption: en ? product.gallery[i].en : product.gallery[i].ko,
              }))}
              expandLabel={t("expandImage")}
              closeLabel={t("lightboxClose")}
            />
          )}
        </section>
      )}

      <section className="prod-sec">
        <div className="section-head">
          <span className="eyebrow">{t("whyItExists")}</span>
          <h2>{t("problemsItTakesOn")}</h2>
        </div>
        <div className="goals">
          {product.goals.map((g, i) => (
            <article className="goal" key={i}>
              <h3>{en ? g.title.en : g.title.ko}</h3>
              <p>{en ? g.body.en : g.body.ko}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="prod-sec">
        <div className="section-head">
          <span className="eyebrow">{t("howItFits")}</span>
          <h2>{t("workflowH2")}</h2>
        </div>
        <div className="steps">
          {product.steps.map((st, i) => (
            <div className="step" key={i}>
              <div>
                <h3>{en ? st.title.en : st.title.ko}</h3>
                <p>{en ? st.body.en : st.body.ko}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="prod-sec">
        <div className="section-head">
          <span className="eyebrow">{t("gettingStarted")}</span>
          <h2>{t("setupH2")}</h2>
        </div>
        <ol className="setup">
          {product.setup.map((st, i) => (
            <li key={i}>
              <span className="num">0{i + 1}</span>
              <div>
                <h3>{en ? st.title.en : st.title.ko}</h3>
                <p>{en ? st.body.en : st.body.ko}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="prod-sec">
        <div className="section-head">
          <span className="eyebrow">{t("whoItsFor")}</span>
          <div>
            <h2>{en ? product.whoH.en : product.whoH.ko}</h2>
            <p className="lead" style={{ marginTop: 12 }}>
              {en ? product.who.en : product.who.ko}
            </p>
          </div>
        </div>
        <dl className="facts">
          {product.facts.map((f, i) => (
            <div key={i}>
              <dt>{en ? f.label.en : f.label.ko}</dt>
              <dd>{en ? f.body.en : f.body.ko}</dd>
            </div>
          ))}
        </dl>
        {product.note && <p className="note" style={{ marginTop: "var(--s3)" }}>{en ? product.note.en : product.note.ko}</p>}
      </section>

      <section className="prod-sec">
        <div className="section-head">
          <span className="eyebrow">{t("goodToKnow")}</span>
          <h2>{t("faqH2")}</h2>
        </div>
        <div className="pfaq">
          {product.faq.map((item, i) => (
            <details key={i}>
              <summary>{en ? item.q.en : item.q.ko}</summary>
              <p>{en ? item.a.en : item.a.ko}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="prod-sec">
        <div className="section-head">
          <span className="eyebrow">{t("related")}</span>
          <h2>{t("whereFrom")}</h2>
        </div>
        <div className="prod-rel">
          {product.rel.map((r) => {
            if (r.kind === "project") {
              return (
                <Link className="rel-item" href={withLocale(`/projects/${r.id}`, locale)} key={r.abbr + r.id}>
                  <span className="initial" aria-hidden="true">
                    {r.abbr}
                  </span>
                  <span>{r.label}</span>
                </Link>
              );
            }
            // WOS-392: the Services panel these anchored is retired — no
            // per-service anchor exists on the merged panel to land on.
            return (
              <Link className="rel-item" href={withLocale("/work/service-products", locale)} key={r.abbr}>
                <span className="initial" aria-hidden="true">
                  {r.abbr}
                </span>
                <span>{en ? r.label.en : r.label.ko}</span>
              </Link>
            );
          })}
        </div>
      </section>

      <aside className="prod-cta">
        <div>
          <h2>
            {product.dev
              ? en
                ? T.wantToSeePilot(product.name).en
                : T.wantToSeePilot(product.name).ko
              : en
                ? T.wantToSee(product.name).en
                : T.wantToSee(product.name).ko}
          </h2>
          <p className="lead" style={{ marginTop: 8 }}>
            {product.dev ? t("wantToSeePilotLead") : t("wantToSeeLead")}
          </p>
        </div>
        <div className="cta">
          <Link className="btn btn-primary" href={withLocale("/contact", locale)} data-contact={product.topic}>
            <span>
              {product.dev
                ? en
                  ? T.askAboutPilot(product.name).en
                  : T.askAboutPilot(product.name).ko
                : en
                  ? T.askAbout(product.name).en
                  : T.askAbout(product.name).ko}
            </span>
            <span className="arr" aria-hidden="true">
              ↗
            </span>
          </Link>
        </div>
      </aside>
    </div>
  );
}
