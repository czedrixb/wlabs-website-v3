import Link from "next/link";
import type { Locale } from "@/lib/locale";
import { withLocale } from "@/lib/locale";
import type { RawServiceProduct } from "@/lib/site/content.wos392";
import { SERVICE_PRODUCTS, SP_INC, spCover, spProduct, kmongUrl } from "@/lib/site/content.wos392";
import { StickyCrumbs } from "@/components/site/chrome/StickyCrumbs";
import { FaqList } from "@/components/site/modules/FaqList";
import { ServiceProductCard } from "./ServiceProductCard";

type Props = { locale: Locale; product: RawServiceProduct };

// Section-head chrome (eyebrow/h2 pairs the template itself supplies, as
// opposed to the per-product h2/lead the JSON carries — see each section
// below for which is which) — hand-authored, provisional Korean, same
// convention as ServiceProductsPanel.tsx. The product's own fields (title,
// sum, lead, who.h2, caps.h2, steps.h2, faq, …) render as-is with no
// locale branch: `product` arrives already resolved to the caller's
// locale (content.wos392.ts's `spProduct()`, backed by a full Korean
// translation now), so only this template's OWN chrome needs the
// separate EN/KO pair below.
const T = {
  whoItsFor: { en: "Who it's for", ko: "이런 분들을 위해" },
  whatYouGet: { en: "What you get", ko: "제공 내용" },
  seeIt: { en: "See it", ko: "실제로 보기" },
  videoComingSoon: { en: "Explainer video · coming soon", ko: "설명 영상 · 준비 중" },
  videoCaption: {
    en: "Explainer video with Korean narration. English subtitles to follow.",
    ko: "한국어 내레이션으로 제작된 설명 영상입니다. 영어 자막은 추후 제공됩니다.",
  },
  packagesPricing: { en: "Packages & pricing", ko: "패키지 및 가격" },
  threePackages: { en: "Three packages, one starting point.", ko: "세 가지 패키지, 하나의 시작점." },
  vatIncl: { en: "VAT incl.", ko: "VAT 포함" },
  inquireAbout: (name: string) => ({ en: `Inquire about ${name}`, ko: `${name} 문의하기` }),
  howItWorks: { en: "How it works", ko: "진행 방식" },
  beforeWeStart: { en: "Before we start", ko: "시작하기 전에" },
  whatWeNeed: { en: "What we need from you.", ko: "필요한 정보입니다." },
  required: { en: "Required", ko: "필수" },
  optional: { en: "Optional", ko: "선택" },
  goodToKnow: { en: "Good to know", ko: "참고 사항" },
  scopeH2: { en: "What we take on, and what we don't.", ko: "저희가 맡는 일과 맡지 않는 일입니다." },
  weCanBuild: { en: "We can build", ko: "가능한 범위" },
  weDontTakeOn: { en: "We don't take on", ko: "맡지 않는 범위" },
  faqH2: { en: "Questions worth asking first.", ko: "미리 확인하면 좋은 질문입니다." },
  related: { en: "Related", ko: "관련" },
  otherServiceProducts: { en: "Other service products", ko: "다른 서비스 상품" },
  allServiceProducts: (n: number) => ({ en: `All ${n} service products`, ko: `${n}개 서비스 상품 전체` }),
  crumbWork: { en: "Work", ko: "하는 일" },
  crumbServiceProducts: { en: "Service Products", ko: "서비스 상품" },
  inquireAboutThisPackage: { en: "Inquire about this package", ko: "이 패키지 문의하기" },
  viewOnKmong: { en: "View on Kmong", ko: "크몽에서 보기" },
  from: { en: "From", ko: "시작가" },
  delivery: { en: "Delivery", ko: "제작 기간" },
  packages: { en: "Packages", ko: "패키지" },
  pricing: { en: "Pricing", ko: "가격 정책" },
  vatIncluded: { en: "VAT included", ko: "VAT 포함" },
  packagesLabel: (n: number) => ({ en: `${n} packages`, ko: `패키지 ${n}개` }),
  details: { en: "Details", ko: "자세히 보기" },
};

const ARROW = (
  <svg className="sp-arr" viewBox="0 0 18 18" aria-hidden="true">
    <path d="M5.5 12.5l7-7M7 5.5h5.5V11" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function IncIcon({ on }: { on: boolean }) {
  return on ? (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 8h8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function relHref(target: string): string | null {
  if (target.startsWith("p:")) return `/projects/${target.slice(2)}`;
  if (target.startsWith("x:")) return `/products/${target.slice(2)}`;
  return null;
}

export function ServiceProductPost({ locale, product: p }: Props) {
  const en = locale === "en";
  const t = <K extends keyof typeof T>(key: K) => {
    const v = T[key];
    return en ? (v as { en: string }).en : (v as { ko: string }).ko;
  };
  const cover = spCover(p);
  const cat = (p.heroCat ?? p.cat) + (p.badge ? ` · ${p.badge}` : "");
  const detailsLabel = en ? T.details.en : T.details.ko;
  const fromLabel = en ? T.from.en : T.from.ko;

  return (
    <div className="wrap sp-post">
      <StickyCrumbs
        locale={locale}
        items={[
          { href: "/work", label: t("crumbWork") },
          { href: "/work/service-products", label: t("crumbServiceProducts") },
          { label: p.crumb },
        ]}
      />

      <header className={`prod-head sp-hero${cover ? " has-shot" : ""}`}>
        <div style={{ display: "grid", gap: "var(--s2)" }}>
          <div className="tag">
            <span className="eyebrow">{cat}</span>
            <span className="ruo">{en ? T.packagesLabel(p.pk.tiers.length).en : T.packagesLabel(p.pk.tiers.length).ko}</span>
          </div>
          <h1>{p.h1 ?? p.title}</h1>
          <p className="lead">{p.lead}</p>
          <dl className="sp-meta">
            <div className="sp-from">
              <dt>{t("from")}</dt>
              <dd>{p.from}</dd>
            </div>
            <div>
              <dt>{t("delivery")}</dt>
              <dd>{p.delivery}</dd>
            </div>
            <div>
              <dt>{t("packages")}</dt>
              <dd>{p.pk.tiers.map((tier) => tier.tier).join(" · ")}</dd>
            </div>
            <div>
              <dt>{t("pricing")}</dt>
              <dd>{t("vatIncluded")}</dd>
            </div>
          </dl>
          <div className="cta">
            <Link className="btn btn-primary" href={withLocale("/contact", locale)} data-contact={p.topic}>
              <span>{t("inquireAboutThisPackage")}</span>
              {ARROW}
            </Link>
            <a className="btn btn-ghost" href={kmongUrl(p)} target="_blank" rel="noopener">
              <span>{t("viewOnKmong")}</span>
              {ARROW}
            </a>
          </div>
        </div>
        <div
          className={`prod-visual pvis${cover ? " sp-shot" : ""}`}
          aria-hidden="true"
          style={cover ? ({ "--shot": `url(${cover})` } as React.CSSProperties) : undefined}
        >
          {!cover && <span className="spc-ph">{en ? `Image · Kmong #${p.id}` : `이미지 · 크몽 #${p.id}`}</span>}
        </div>
      </header>

      <section className="prod-sec">
        <div className="section-head">
          <span className="eyebrow">{t("whoItsFor")}</span>
          <h2>{p.who.h2}</h2>
          <p className="lead">{p.who.lead}</p>
        </div>
        <div className="goals sp-who">
          {p.who.items.map((item, i) => (
            <article className="goal" key={i}>
              <p>{item}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="prod-sec">
        <div className="section-head">
          <span className="eyebrow">{t("whatYouGet")}</span>
          <h2>{p.caps.h2}</h2>
        </div>
        <div className="feats sp-feats">
          {p.caps.items.map(([title, body], i) => (
            <article className="feat" key={i}>
              <span className="num">0{i + 1}</span>
              <h3>{title}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="prod-sec">
        <div className="section-head">
          <span className="eyebrow">{t("seeIt")}</span>
          <h2>{p.see}</h2>
        </div>
        <figure className="sp-video">
          <div className="sp-video-box">
            <span className="sp-play" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M7 4.2v15.6L19.5 12z" fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="sp-video-label">{en ? T.videoComingSoon.en : T.videoComingSoon.ko}</span>
          </div>
          <figcaption>{en ? T.videoCaption.en : T.videoCaption.ko}</figcaption>
        </figure>
      </section>

      <section className="prod-sec">
        <div className="section-head">
          <span className="eyebrow">{t("packagesPricing")}</span>
          <h2>{t("threePackages")}</h2>
          <p className="lead">{p.pk.lead}</p>
        </div>
        <div className="sp-pk">
          {p.pk.tiers.map((tier) => (
            <article className={`card sp-tier${tier.tier === "Premium" ? " is-premium" : ""}`} key={tier.tier}>
              <span className="sp-tier-name">{tier.tier}</span>
              <div className="sp-price">
                <b>{tier.amount}</b>
                <span>{en ? T.vatIncl.en : T.vatIncl.ko}</span>
              </div>
              <h3>{tier.title}</h3>
              <p>{tier.body}</p>
              <dl className="sp-specs">
                {tier.specs.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              {tier.inc && (
                <ul className="sp-inc">
                  {tier.inc.map((on, i) => (
                    <li className={on ? "on" : "off"} key={SP_INC[i]}>
                      <IncIcon on={!!on} />
                      <span>{SP_INC[i]}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="sp-tier-cta">
                <Link className="btn btn-ghost" href={withLocale("/contact", locale)} data-contact={p.topic}>
                  <span>{en ? T.inquireAbout(tier.tier).en : T.inquireAbout(tier.tier).ko}</span>
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="prod-sec">
        <div className="section-head">
          <span className="eyebrow">{t("howItWorks")}</span>
          <h2>{p.steps.h2}</h2>
          <p className="lead">{p.steps.lead}</p>
        </div>
        <div className={`steps sp-steps${p.steps.items.length > 5 ? " is-8" : ""}`}>
          {p.steps.items.map(([title, body], i) => (
            <div className="step" key={i}>
              <div>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="prod-sec">
        <div className="section-head">
          <span className="eyebrow">{t("beforeWeStart")}</span>
          <h2>{en ? T.whatWeNeed.en : T.whatWeNeed.ko}</h2>
          <p className="lead">{p.need.lead}</p>
        </div>
        <div className="sp-need">
          {(
            [
              [t("required"), p.need.req],
              [t("optional"), p.need.opt],
            ] as const
          ).map(([label, items]) => (
            <div className="sp-need-col" key={label}>
              <span className="sp-need-label">{label}</span>
              <ol>
                {items.map(([title, body], i) => (
                  <li key={i}>
                    <span className="num">{i + 1}</span>
                    <div>
                      <h3>{title}</h3>
                      <p>{body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </section>

      {p.scope && (
        <section className="prod-sec">
          <div className="section-head">
            <span className="eyebrow">{t("goodToKnow")}</span>
            <h2>{en ? T.scopeH2.en : T.scopeH2.ko}</h2>
          </div>
          <div className="sp-scope">
            {(
              [
                [t("weCanBuild"), p.scope.can, true],
                [t("weDontTakeOn"), p.scope.cant, false],
              ] as const
            ).map(([heading, items, ok]) => (
              <div key={heading}>
                <h3>{heading}</h3>
                <ul className="sp-inc">
                  {items.map((item) => (
                    <li className={ok ? "on" : "off"} key={item}>
                      <IncIcon on={ok} />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="prod-sec">
        <div className="section-head">
          <span className="eyebrow">{t("goodToKnow")}</span>
          <h2>{en ? T.faqH2.en : T.faqH2.ko}</h2>
        </div>
        <FaqList
          locale={locale}
          items={p.faq.map(([q, a], i) => ({ id: `${p.id}-${i}`, question: q, answer: a }))}
          idBase={`sf-${p.id}`}
          className="pfaq2"
          defaultOpenIndex={0}
        />
      </section>

      <section className="prod-sec">
        <div className="section-head">
          <span className="eyebrow">{t("related")}</span>
          <h2>{p.relH}</h2>
        </div>
        {p.rel.length > 0 && (
          <div className="prod-rel sp-rel">
            {p.rel.map(([initial, name, target]) => {
              const href = relHref(target);
              const inner = (
                <>
                  <span className="initial" aria-hidden="true">
                    {initial}
                  </span>
                  <span>{name}</span>
                </>
              );
              return href ? (
                <Link className="rel-item" href={withLocale(href, locale)} key={initial + name}>
                  {inner}
                </Link>
              ) : (
                <span className="rel-item is-static" key={initial + name}>
                  {inner}
                </span>
              );
            })}
          </div>
        )}
        <div className="sp-other-head">
          <span className="sp-need-label">{en ? T.otherServiceProducts.en : T.otherServiceProducts.ko}</span>
          <Link className="link" href={withLocale("/work/service-products", locale)}>
            <span>
              {en
                ? T.allServiceProducts(SERVICE_PRODUCTS.length).en
                : T.allServiceProducts(SERVICE_PRODUCTS.length).ko}
            </span>{" "}
            →
          </Link>
        </div>
        <div className="sp-grid">
          {p.other.map((id) => {
            const other = spProduct(id, locale);
            return other ? (
              <ServiceProductCard key={id} locale={locale} product={other} detailsLabel={detailsLabel} fromLabel={fromLabel} />
            ) : null;
          })}
        </div>
      </section>

      <aside className="prod-cta">
        <div>
          <h2>{p.cta[0]}</h2>
          <p className="lead" style={{ marginTop: 8 }}>
            {p.cta[1]}
          </p>
        </div>
        <div className="cta">
          <a className="btn btn-ghost" href={kmongUrl(p)} target="_blank" rel="noopener">
            <span>{t("viewOnKmong")}</span>
            {ARROW}
          </a>
          <Link className="btn btn-primary" href={withLocale("/contact", locale)} data-contact={p.topic}>
            <span>{t("inquireAboutThisPackage")}</span>
            {ARROW}
          </Link>
        </div>
      </aside>
    </div>
  );
}
