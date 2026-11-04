// <wl-logo-mark-bg> — the W Labs wave-interference mark as a page background.
//
// Replaces the W sphere on wsoft.space. Figma: W Labs Website Revamp,
// "logo mark as bg" 3256:101361 — #D3D3D3 at 60%, progressive layer blur
// 40 (bottom left) → 8 (top right) at a 1648 px wide mark.
//
// Motion follows the brand film (WOT-855): the nodes drift along their own
// wave lines toward the tip — the tip node included — fade in at the start
// of the line and fade out where it ends. At t = 0 every node sits on its exact point, so the first
// frame — and the reduced-motion frame — is the Figma comp.
//
// One self-contained file — load it with a plain <script> (or as a module,
// or import it once in the app entry) and use <wl-logo-mark-bg>.
// Framework-free: a custom element, one canvas for the sharp art, and five
// copies of it with CSS blur, each masked to its band of the diagonal and
// summed with plus-lighter (tent weights that add up to 1, so the blur
// interpolates between bands instead of ghosting).
//
// Attributes
//   speed  — drift in mark units per second (default 12; mark is 224 wide)
//   color  — fill (default #D3D3D3)
//   alpha  — layer opacity (default 0.6)
//   static — present = no motion at all
//   blur   — multiplier on the Figma blur (default 1; 0 = sharp, for checks)

(() => {
if (typeof window === 'undefined' || !window.customElements) return; // SSR: nothing to do on the server

// ── mark geometry, in mark units (the mark is 224 × 118) ──────────────────
// Generated from Brand Film/02 - logo build/src: the four official wave
// centrelines, the fit that maps them onto the mark, and the nodes [x, y, r].
// Stroked at LINE_W they match the official outline. Do not hand-edit.
const MARK_W = 224, MARK_H = 118;
const LINE_W = 1.0; // stroke width in mark units (fit.json halfWidthMedian × 2)
const FIT = {"s":0.06980000000000001,"sy":0.07010000000000002,"tx":-0.10000000000000014,"ty":3.1000000000000005};
const WAVES = [
 "M0.654297 406.27C191.969 388.715 561.104 450.576 452.409 823.187C357.247 1149.4 264.888 1443.95 627.144 1443.95C945.16 1443.95 1023.92 265.803 1338.97 243.892C1662.1 221.419 885.945 1630.69 1837.51 1630.69C2417.76 1630.69 2088.02 270.567 2975.59 34.8409C3237.56 -34.734 3237.19 37.4202 3143.65 134.234C3083.46 190.556 2904.28 405.575 2669.14 815.073",
 "M0.654297 406.269C177.375 391.641 535.505 415.379 489.373 590.799C431.704 810.095 85.4395 1451.14 597.318 1451.14C1052.56 1451.14 1008.15 308.697 1446.37 327.961C1829.84 344.818 1107.43 1544.53 1851.32 1594.85C2477.77 1637.23 2567.19 383.804 3129.34 8.64941",
 "M0.654297 406.27C200.961 388.715 579.893 446.199 489.373 816.244C411.099 1136.23 327.53 1446.87 621.596 1446.87C950.539 1446.87 768.572 403.393 1424.89 403.393C2018.46 403.393 1309.26 1492.23 1839.15 1544.56C2493.48 1609.18 2346.8 415.12 3136.46 8.64941",
 "M0.654297 406.269C435.361 406.269 631.69 503.531 482.258 1034.41C349.308 1506.74 628.961 1447.52 657.319 1443.95C714.475 1436.77 903.48 1415.14 1138.49 790.187C1245.89 504.567 1368.64 473.516 1517.98 481.302C1683.97 489.956 1841.52 672.547 1752.42 1162.63C1709.21 1400.25 1826.67 1514.11 1994.98 1499.25C2668.23 1439.85 2688.16 347.732 3136.46 8.64941"
];
const NODES = [[216.3,4.8,4.87],[105,91.1,3.49],[174.9,58.4,3.48],[117.5,58.4,3.45],[93.2,20.1,2.08],[79.4,58.4,2.08],[34.5,73,2.08],[22.7,91.1,2.08],[21.2,33.7,1.54],[51.5,101.6,1.41],[24.9,35.8,1.41],[35.2,103.4,1.4],[18.3,32.9,1.24],[27.5,38.2,1.05],[16,32.4,1.04],[189.8,53.3,1.01],[37.6,104.2,1],[145.3,107.7,1],[54.5,96.1,0.99],[53.8,100.6,0.99],[48.8,103.3,0.99],[75.4,42.4,0.95],[157.6,101.4,0.95],[153.6,104.6,0.95],[138,114.7,0.95],[149.7,105.5,0.94],[142.4,112.4,0.91],[13.6,32,0.9],[33.9,41.4,0.9],[32.5,50.6,0.9],[39.8,104.5,0.9]];

const FIGMA_W = 1648;            // width the blur values were set at
const BLUR_START = 8, BLUR_END = 40; // Figma layer blur, top right → bottom left
const BANDS = 5;
const SAMPLES = 1600;            // points per line in the lookup table
const FADE = 0.035;              // share of a line spent fading in at its start
const HOLD = 0.06;               // after the end, a node waits there this long (in line shares) while it fades out
const PERIOD = 1 + HOLD;
const SETTLE = 0.04;             // near its home point a node eases onto its exact Figma centre

// Figma's blur value is 2σ (its export writes blur 40 as stdDeviation 20); CSS blur() takes σ.
const sigma = (k) => (BLUR_START + (BLUR_END - BLUR_START) * k) / 2;

// ── geometry, built once ──────────────────────────────────────────────────
let GEO = null;
function geometry() {
  if (GEO) return GEO;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  document.body.appendChild(svg);
  const lines = WAVES.map((d) => {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
    const L = p.getTotalLength();
    const pts = new Float32Array((SAMPLES + 1) * 2);
    for (let i = 0; i <= SAMPLES; i++) {
      const q = p.getPointAtLength((L * i) / SAMPLES);
      pts[i * 2] = q.x * FIT.s + FIT.tx;
      pts[i * 2 + 1] = q.y * FIT.sy + FIT.ty;
    }
    // length in mark units, for a speed that reads the same on every line
    let len = 0;
    for (let i = 1; i <= SAMPLES; i++) len += Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]);
    return { pts, len, path: new Path2D(d) };
  });
  svg.remove();
  // each node rides the line it sits on: nearest sample, plus the small offset to its exact centre
  const nodes = NODES.map(([x, y, r], idx) => {
    let best = { d: Infinity };
    lines.forEach((ln, li) => {
      for (let i = 0; i <= SAMPLES; i++) {
        const dx = x - ln.pts[i * 2], dy = y - ln.pts[i * 2 + 1], d = dx * dx + dy * dy;
        if (d < best.d) best = { d, li, k: i / SAMPLES, ox: dx, oy: dy };
      }
    });
    return { x, y, r, li: best.li, k: best.k, ox: best.ox, oy: best.oy,
      // small per-node variation so they don't move as one rigid set
      rate: 0.8 + 0.4 * ((idx * 0.6180339887) % 1) };
  });
  GEO = { lines, nodes };
  return GEO;
}

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

function pointAt(line, k) {
  const f = k * SAMPLES, i = Math.min(SAMPLES - 1, Math.floor(f)), t = f - i, p = line.pts;
  return [p[i * 2] + (p[i * 2 + 2] - p[i * 2]) * t, p[i * 2 + 1] + (p[i * 2 + 3] - p[i * 2 + 1]) * t];
}

// ── element ───────────────────────────────────────────────────────────────
class WlLogoMarkBg extends HTMLElement {
  connectedCallback() {
    const geo = geometry();
    const root = this.attachShadow ? (this.shadowRoot || this.attachShadow({ mode: 'open' })) : this;
    root.innerHTML = `<style>
      :host { display: block; position: relative; pointer-events: none; aspect-ratio: ${MARK_W} / ${MARK_H}; }
      .stack { position: absolute; inset: 0; isolation: isolate; }
      canvas { position: absolute; display: block; }
      canvas + canvas { mix-blend-mode: plus-lighter; }
    </style><div class="stack" part="stack"></div>`;
    this.stack = root.querySelector('.stack');
    this.src = document.createElement('canvas');
    this.ctx = this.src.getContext('2d');
    this.layers = Array.from({ length: BANDS }, (_, b) => {
      const c = document.createElement('canvas');
      // tent mask along the diagonal: band b peaks at b/(BANDS-1), top right (0) → bottom left (1)
      const at = b / (BANDS - 1), w = 1 / (BANDS - 1), pc = (v) => `${(v * 100).toFixed(2)}%`;
      const stops = [];
      if (b > 0) stops.push(`transparent ${pc(at - w)}`);
      stops.push(`#000 ${pc(at)}`);
      if (b < BANDS - 1) stops.push(`transparent ${pc(at + w)}`);
      const g = `linear-gradient(to bottom left, ${stops.join(', ')})`;
      c.style.maskImage = c.style.webkitMaskImage = g;
      this.stack.appendChild(c);
      return { c, ctx: c.getContext('2d'), k: at };
    });
    this.geo = geo;
    this.t0 = performance.now();
    this.visible = true;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(this);
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.kick(); });
    this.io.observe(this);
    this.onMotion = () => this.kick();
    this.reduced.addEventListener('change', this.onMotion);
    this.layout();
  }

  disconnectedCallback() {
    this.ro?.disconnect();
    this.io?.disconnect();
    this.reduced?.removeEventListener('change', this.onMotion);
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  get still() { return this.hasAttribute('static') || this.reduced.matches; }

  layout() {
    const w = this.clientWidth, h = this.clientHeight;
    if (!w || !h) return;
    this.scale = w / MARK_W;                                  // px per mark unit
    const k = (w / FIGMA_W) * +(this.getAttribute('blur') ?? 1); // blur scales with the mark
    this.pad = Math.ceil(sigma(1) * k * 3);                   // room for the widest blur to fall off
    // the blur hides detail, so the source never needs more than 1.5× density
    this.dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const cw = Math.round((w + this.pad * 2) * this.dpr), ch = Math.round((h + this.pad * 2) * this.dpr);
    for (const c of [this.src, ...this.layers.map((l) => l.c)]) { c.width = cw; c.height = ch; }
    for (const l of this.layers) {
      Object.assign(l.c.style, {
        left: `${-this.pad}px`, top: `${-this.pad}px`,
        width: `${w + this.pad * 2}px`, height: `${h + this.pad * 2}px`,
        filter: k ? `blur(${(sigma(l.k) * k).toFixed(2)}px)` : 'none',
      });
    }
    this.stack.style.opacity = this.getAttribute('alpha') ?? '0.6';
    this.draw(this.elapsed());
    this.kick();
  }

  elapsed() { return this.still ? 0 : (performance.now() - this.t0) / 1000; }

  kick() {
    if (this.raf || this.still || !this.visible) return;
    const tick = () => {
      this.raf = 0;
      if (this.still || !this.visible) return;
      this.draw(this.elapsed());
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  draw(t) {
    const { ctx, src, geo } = this;
    if (!this.scale) return;
    const s = this.scale * this.dpr, o = this.pad * this.dpr;
    const color = this.getAttribute('color') || '#D3D3D3';
    const speed = +(this.getAttribute('speed') || 12);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, src.width, src.height);
    // lines: the official centrelines, stroked in wave-file space through the fit
    ctx.setTransform(FIT.s * s, 0, 0, FIT.sy * s, o + FIT.tx * s, o + FIT.ty * s);
    ctx.strokeStyle = color;
    ctx.lineWidth = LINE_W / FIT.s;
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const ln of geo.lines) ctx.stroke(ln.path);
    // nodes: drift along their line toward the tip, looping
    ctx.setTransform(s, 0, 0, s, o, o);
    ctx.fillStyle = color;
    for (const n of geo.nodes) {
      let x = n.x, y = n.y, r = n.r;
      if (t > 0) {
        const ln = geo.lines[n.li];
        // k runs past 1 into the hold: the node sits on the line's end and fades into it
        const k = (n.k + (t * speed * n.rate) / ln.len) % PERIOD;
        // the Figma centres sit a hair off the centreline; that offset only applies at home,
        // and at home a node is always whole — the tip node lives at its line's very end
        const dk = Math.abs(k - n.k), home = smooth(1 - Math.min(dk, PERIOD - dk) / SETTLE);
        const vis = Math.max(home, smooth(k / FADE) * smooth((PERIOD - k) / HOLD));
        if (vis <= 0.001) continue;
        const [px, py] = pointAt(ln, Math.min(k, 1));
        x = px + n.ox * home; y = py + n.oy * home; r = n.r * (0.4 + 0.6 * vis);
        ctx.globalAlpha = vis;
      }
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    for (const l of this.layers) {
      l.ctx.clearRect(0, 0, src.width, src.height);
      l.ctx.drawImage(src, 0, 0);
    }
  }
}

if (!customElements.get('wl-logo-mark-bg')) customElements.define('wl-logo-mark-bg', WlLogoMarkBg);
})();
