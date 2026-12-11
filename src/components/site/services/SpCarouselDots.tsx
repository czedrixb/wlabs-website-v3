"use client";

import { useEffect, useRef, useState } from "react";

type Props = { count: number };

// WOS-392: the Home preview's phone swipe-carousel dots — ported from the
// handoff's renderSpLists() (snippets/service-products-render.js), which
// derives the dot count from the track's own children rather than a prop.
// Here the count is just the number of cards, and the ref attaches to the
// `.sp-grid` immediately before this component in the DOM (its CSS
// sibling, same as the static build's `track = d.previousElementSibling`).
export function SpCarouselDots({ count }: Props) {
  const dotsRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const dots = dotsRef.current;
    const track = dots?.previousElementSibling as HTMLElement | null;
    if (!dots || !track) return;
    function onScroll() {
      const card = track!.children[0] as HTMLElement | undefined;
      const w = card?.getBoundingClientRect().width || 1;
      const i = Math.round(track!.scrollLeft / (w + 12));
      setActive(i);
    }
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => track.removeEventListener("scroll", onScroll);
  }, []);

  function goTo(i: number) {
    const track = dotsRef.current?.previousElementSibling as HTMLElement | null;
    track?.children[i]?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "start" });
  }

  return (
    <div className="sp-dots" ref={dotsRef}>
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          type="button"
          aria-label={String(i + 1)}
          aria-current={i === active ? "true" : undefined}
          onClick={() => goTo(i)}
        />
      ))}
    </div>
  );
}
