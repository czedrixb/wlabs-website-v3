import { Fragment } from "react";
import Link from "next/link";
import type { Locale } from "@/lib/locale";
import { withLocale } from "@/lib/locale";

export type Crumb = { href?: string; label: string };

type Props = { locale: Locale; items: Crumb[] };

// WOS-392 (handoff item 5): the sticky breadcrumb band for single pages —
// product, project and service posts. Pins under the header at every
// width, on the page ground, with the Work tabs' own hairline-and-fall-off
// edge underneath (site.css's `.crumbs-sticky`, appended alongside the
// Service Products rules); on phones the current page's crumb keeps to one
// line and ends in an ellipsis, since the h1 right below carries the full
// title. Replaces the plain inline `<nav className="crumbs">` every one of
// those three pages used to hand-roll.
export function StickyCrumbs({ locale, items }: Props) {
  return (
    <nav className="crumbs crumbs-sticky" aria-label="breadcrumb">
      {items.map((item, i) => (
        // A plain Fragment, not a wrapping element — the mobile ellipsis
        // rule (site.css's `.crumbs-sticky>b`) and `.crumbs`'s own flex
        // layout both need the current page's `<b>` (and each link) as a
        // true direct child of the nav, not a grandchild through a span.
        <Fragment key={item.label}>
          {item.href ? <Link href={withLocale(item.href, locale)}>{item.label}</Link> : <b>{item.label}</b>}
          {i < items.length - 1 && <span>/</span>}
        </Fragment>
      ))}
    </nav>
  );
}
