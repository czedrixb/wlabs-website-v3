"use client";

import { useEffect, useId, useRef, useState } from "react";

// WOS-392 (handoff item 6, "Karlo's rule, 2026-12-10"): a custom dropdown
// for the inquiry form's topic <select>, because the native popup can't be
// placed (macOS centres it on the chosen option, right over the field).
// Markup/classes (.dd/.dd-native/.dd-btn/.dd-list) are the handoff's own —
// snippets/service-products.css ships every rule this component renders
// into unchanged, including the dark-sheet vs light-tuner contrast split
// (`.sheet .dd-btn` / `#contact .sp-tuner .field .dd-btn`), so `dark` below
// only switches the *list* (which escapes into `position:fixed`, outside
// that ancestor chain) — the button's own skin follows its DOM ancestry
// exactly like the rest of `.field` already does.
//
// The real <select> stays in the form (visually hidden via .dd-native, not
// removed) so ContactForm/ContactSheet's existing FormData-based submit and
// native `required` validation need no rewiring — this component only
// replaces how the value is PICKED, not how it's carried.
export type SelectMenuOption = { value: string; label: string };

type Props = {
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectMenuOption[];
  required?: boolean;
  dark?: boolean;
  placeholder?: string;
  selectRef?: React.Ref<HTMLSelectElement>;
};

// Row/gap figures match the CSS exactly (.dd-list{padding:6px},
// .dd-list li{min-height:40px}) — used only to estimate the list's height
// before it's rendered, to decide whether it flips above the field.
const ROW_H = 40;
const LIST_PAD = 12;
const GAP = 6;
const MOBILE_TABBAR = 64;

type Pos = { left: number; width: number; maxHeight: number; top?: number; bottom?: number; up: boolean };

export function SelectMenu({ id, name, value, onChange, options, required, dark, placeholder, selectRef }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const typeAhead = useRef({ query: "", timer: 0 });
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [pos, setPos] = useState<Pos | null>(null);

  const selected = options.find((o) => o.value === value) ?? null;

  function openList() {
    const btn = btnRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const isPhone = window.matchMedia("(max-width: 743.98px)").matches;
    // The phone tab bar sits fixed over the viewport's own bottom edge —
    // "near the bottom of the viewport" has to mean above THAT, not the
    // literal window height, or the list would open half-hidden under it.
    const floor = window.innerHeight - (isPhone ? MOBILE_TABBAR : 0);
    const estHeight = Math.min(options.length * ROW_H + LIST_PAD, 320);
    const below = floor - r.bottom - GAP;
    const above = r.top - GAP;
    const up = below < estHeight && above > below;
    setPos({
      left: r.left,
      width: r.width,
      maxHeight: Math.max(120, Math.min(estHeight, up ? above : below)),
      top: up ? undefined : r.bottom + GAP,
      bottom: up ? window.innerHeight - r.top + GAP : undefined,
      up,
    });
    setActiveIndex(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  }

  function closeList() {
    setOpen(false);
  }

  function choose(i: number) {
    const opt = options[i];
    if (!opt) return;
    onChange(opt.value);
    closeList();
    btnRef.current?.focus();
  }

  // Closes on an outside click or any scroll/resize, rather than tracking
  // the field's position live — the list is short-lived enough that a
  // fresh measurement on the next open reads better than fighting re-layout
  // mid-scroll.
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) closeList();
    }
    function onScroll() {
      closeList();
    }
    document.addEventListener("mousedown", onDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open]);

  function matchTypeAhead(ch: string) {
    const ta = typeAhead.current;
    window.clearTimeout(ta.timer);
    ta.query += ch.toLowerCase();
    ta.timer = window.setTimeout(() => {
      ta.query = "";
    }, 500);
    const i = options.findIndex((o) => o.label.toLowerCase().startsWith(ta.query));
    if (i >= 0) setActiveIndex(i);
  }

  function onButtonKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        openList();
        return;
      }
      setActiveIndex((i) => {
        const n = options.length;
        return e.key === "ArrowDown" ? (i + 1) % n : (i - 1 + n) % n;
      });
      return;
    }
    if (e.key === "Home" && open) {
      e.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (e.key === "End" && open) {
      e.preventDefault();
      setActiveIndex(options.length - 1);
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (open) choose(activeIndex);
      else openList();
      return;
    }
    if (e.key === "Escape" && open) {
      // Stop here — closes only the list. A bare Escape left to bubble
      // would also trip ContactSheet's document-level Escape handler and
      // close the whole sheet underneath it.
      e.stopPropagation();
      e.preventDefault();
      closeList();
      return;
    }
    if (e.key.length === 1 && /\S/.test(e.key)) {
      if (!open) openList();
      matchTypeAhead(e.key);
    }
  }

  return (
    <div className="dd" ref={rootRef}>
      <select
        id={id}
        name={name}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="dd-native"
        tabIndex={-1}
        aria-hidden="true"
        ref={selectRef}
        // ContactSheet focuses this element 50ms after opening (v3's own
        // #c-topic hand-off) — redirect that straight to the visible
        // trigger, since the native select itself is hidden and takes no
        // visible focus ring.
        onFocus={() => btnRef.current?.focus()}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        ref={btnRef}
        className={selected ? "dd-btn" : "dd-btn is-empty"}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={open ? `${listboxId}-opt-${activeIndex}` : undefined}
        onClick={() => (open ? closeList() : openList())}
        onKeyDown={onButtonKeyDown}
      >
        <span>{selected ? selected.label : placeholder}</span>
      </button>
      {open && pos && (
        <ul
          id={listboxId}
          role="listbox"
          className={`dd-list is-open${pos.up ? " is-up" : ""}${dark ? " is-dark" : ""}`}
          style={{ left: pos.left, width: pos.width, maxHeight: pos.maxHeight, top: pos.top, bottom: pos.bottom }}
        >
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${listboxId}-opt-${i}`}
              role="option"
              aria-selected={o.value === value}
              className={i === activeIndex ? "is-active" : ""}
              onMouseEnter={() => setActiveIndex(i)}
              onClick={() => choose(i)}
            >
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
