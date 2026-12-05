/* Thehrav: a design concept by U Scale.
   1. The cut-out word: a solid page with the name cut out of it; a live sea shows only inside the letters.
   2. The hero: scroll pushes you through a letter into the sea.
   3. The idea: one sentence that fills in as you read it.
   4. Three days: a weekend you scroll through, with one tide line under it and the sky changing by the hour.
   5. The house, the pack list, the night footer, and the colour of the page through the day. */
import { initMotion, motionMode } from './motion.js?v=f8e73096';
import { createSea } from './sea.js?v=f8e73096';

const { gsap, ScrollTrigger, SplitText, Lenis } = window;
const root = document.documentElement;
const mode = motionMode();
const full = mode === 'full' && !!gsap;
const calm = !full;
const phone = () => innerWidth < 700;
const fontsReady = Promise.all([
  document.fonts?.load('800 100px Eczar', 'Thehrav'), document.fonts?.load('800 100px Eczar', 'ठहराव'),
  document.fonts?.load('500 20px Anek'),
]).catch(() => {}).then(() => document.fonts?.ready);

/* ---------- 1. the cut-out word ---------- */
const SVGNS = 'http://www.w3.org/2000/svg';
const mk = (n, a = {}) => { const e = document.createElementNS(SVGNS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
let cutId = 0;
// lays out lines of text to fill `box` (a DOMRect relative to the svg), cuts them out of a filled rect,
// and returns the group to transform plus the deepest point inside the strokes (where a zoom should aim)
function buildCut(svg, box, lines, { weight = 800, align = 'left' } = {}) {
  const W = svg.clientWidth, H = svg.clientHeight;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.replaceChildren();
  const c = document.createElement('canvas').getContext('2d');
  const font = (fs) => `${weight} ${fs}px Eczar`;
  // fit each line to the box width, then shrink all of them together if they are too tall
  const gap = 0.2;
  let rows = lines.map((t) => { c.font = font(100); const m = c.measureText(t); const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight; return { t, fs: (box.width / w) * 100 }; });
  const meas = (r) => { c.font = font(r.fs); const m = c.measureText(r.t); r.l = m.actualBoundingBoxLeft; r.w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight; r.a = m.actualBoundingBoxAscent; r.d = m.actualBoundingBoxDescent; r.h = r.a + r.d; };
  rows.forEach(meas);
  const total = () => rows.reduce((s, r) => s + r.h, 0) + gap * rows[0].fs * (rows.length - 1);
  const k = Math.min(1, box.height / total());
  if (k < 1) { rows.forEach((r) => { r.fs *= k; meas(r); }); }
  let y = box.top + (box.height - total()) / 2;
  rows.forEach((r) => { r.x = box.left + (align === 'center' ? (box.width - r.w) / 2 : 0) + r.l; r.y = y + r.a; r.top = y; y += r.h + gap * r.fs; });

  const id = 'cut' + ++cutId;
  const mask = mk('mask', { id, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: W, height: H });
  mask.appendChild(mk('rect', { x: -10, y: -10, width: W + 20, height: H + 20, fill: '#fff' }));
  const g = mk('g'); mask.appendChild(g);
  rows.forEach((r) => { const t = mk('text', { x: r.x, y: r.y, fill: '#000', 'font-family': 'Eczar', 'font-weight': weight, 'font-size': r.fs }); t.textContent = r.t; g.appendChild(t); });
  const defs = mk('defs'); defs.appendChild(mask); svg.appendChild(defs);
  svg.appendChild(mk('rect', { class: 'veil__fill', x: -10, y: -10, width: W + 20, height: H + 20, mask: `url(#${id})` }));

  // an ink map at quarter size: a distance field finds the thickest stroke, and the sun search uses it too
  const f = 4, mw = Math.ceil(W / f), mh = Math.ceil(H / f);
  const cv = document.createElement('canvas'); cv.width = mw; cv.height = mh;
  const x2 = cv.getContext('2d'); x2.scale(1 / f, 1 / f); x2.fillStyle = '#000';
  rows.forEach((r) => { x2.font = font(r.fs); x2.fillText(r.t, r.x, r.y); });
  const px = x2.getImageData(0, 0, mw, mh).data;
  const ink = (x, y) => (x >= 0 && y >= 0 && x < mw && y < mh ? px[(Math.round(y) * mw + Math.round(x)) * 4 + 3] > 127 : false);
  const d = new Float32Array(mw * mh);
  for (let i = 0; i < d.length; i++) d[i] = px[i * 4 + 3] > 127 ? 1e9 : 0;
  const at = (x, y) => (x < 0 || y < 0 || x >= mw || y >= mh ? 0 : d[y * mw + x]);
  for (let yy = 0; yy < mh; yy++) for (let xx = 0; xx < mw; xx++) { const i = yy * mw + xx; if (d[i]) d[i] = Math.min(d[i], at(xx - 1, yy) + 1, at(xx, yy - 1) + 1, at(xx - 1, yy - 1) + 1.414, at(xx + 1, yy - 1) + 1.414); }
  for (let yy = mh - 1; yy >= 0; yy--) for (let xx = mw - 1; xx >= 0; xx--) { const i = yy * mw + xx; if (d[i]) d[i] = Math.min(d[i], at(xx + 1, yy) + 1, at(xx, yy + 1) + 1, at(xx + 1, yy + 1) + 1.414, at(xx - 1, yy + 1) + 1.414); }
  const cx = (box.left + box.width * 0.42) / f, cy = (rows[0].top + rows[0].h * 0.55) / f;
  let best = -1, bx = 0, by = 0;
  for (let yy = 0; yy < mh; yy++) for (let xx = 0; xx < mw; xx++) { const v = d[yy * mw + xx]; if (!v) continue; const s = v - Math.hypot(xx - cx, (yy - cy) * 1.5) * 0.03; if (s > best) { best = s; bx = xx; by = yy; } }
  return { g, rows, origin: [bx * f, by * f], depth: Math.max(4, d[by * mw + bx] * f), W, H, ink: (x, y) => ink(x / f, y / f) };
}
// the sun (or moon) goes where a letter will show it: the inked point nearest the target
function placeLight(cut, tx, ty) {
  let bestX = tx, bestD = Infinity;
  for (let dx = 0; dx < cut.W * 0.4; dx += 4) for (const s of [1, -1]) { const x = tx + dx * s; if (cut.ink(x, ty) && cut.ink(x - 10, ty) && cut.ink(x + 10, ty) && dx < bestD) { bestD = dx; bestX = x; } }
  return [bestX, ty];
}

/* ---------- motion kit (smooth scroll, header, line reveals, image unveils) ---------- */
const motion = initMotion({ gsap, ScrollTrigger, SplitText, Lenis });
const lenis = motion.lenis; window.__th = { lenis };
document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const id = a.getAttribute('href'); const el = id.length > 1 && document.querySelector(id);
  if (!el && id !== '#top') return; e.preventDefault();
  const target = id === '#top' ? 0 : el;
  if (lenis) lenis.scrollTo(target, { duration: 1.6 }); else (target === 0 ? scrollTo({ top: 0 }) : el.scrollIntoView());
  if (el && !full) el.setAttribute('tabindex', '-1'), el.focus({ preventScroll: true });
}));

/* ---------- 2. hero ---------- */
const hero = document.querySelector('.hero'), pin = hero.querySelector('.hero__pin');
const heroSvg = hero.querySelector('.hero__veil'), wordBox = hero.querySelector('.hero__word');
let heroSea = null, firstFrame; const seaShown = new Promise((r) => { firstFrame = r; });
try { heroSea = createSea(hero.querySelector('.hero__sea'), { calm, onFirstFrame: firstFrame, onBreath: (b) => btn.style.setProperty('--b', b.toFixed(3)) }); } catch (e) { console.warn(e); }
if (!heroSea) firstFrame();
let heroCut = null;
function layoutHero() {
  const p = pin.getBoundingClientRect(), b = wordBox.getBoundingClientRect();
  // the word runs nearly edge to edge, wider than the text column
  const edge = Math.max(10, p.width * (phone() ? 0.035 : 0.022));
  const box = { left: edge, top: b.top - p.top, width: p.width - edge * 2, height: b.height };
  heroCut = buildCut(heroSvg, box, phone() ? ['Thehrav', 'ठहराव'] : ['Thehrav']);
  const r0 = heroCut.rows[0];
  const horizon = r0.top + r0.h * 0.56;
  // the sun sits just on the horizon, inside a wide letter: it is about to set over the sea
  heroSea?.frame(horizon / p.height, placeLight(heroCut, box.left + box.width * (phone() ? 0.56 : 0.62), horizon - r0.h * 0.07));
}

// breathe with the sea: six slow breaths, in over 4 s as the swell rises, out over 6 s as it falls
const btn = document.getElementById('breathe'), status = document.getElementById('breath-status');
const idle = status.textContent, BREATHS = 6, IN = 4000, OUT = 6000;
let timers = [];
const clear = () => { timers.forEach(clearTimeout); timers = []; };
const label = btn.querySelector('.breath-label');
function stopBreath(done) {
  clear(); heroSea?.guide(false); hero.classList.remove('is-guiding'); btn.setAttribute('aria-pressed', 'false'); label.textContent = 'Breathe with the sea';
  status.textContent = done ? 'Six breaths. Stay as long as you like.' : idle;
}
function startBreath() {
  clear(); heroSea?.guide(true); hero.classList.add('is-guiding'); btn.setAttribute('aria-pressed', 'true'); label.textContent = 'Stop';
  for (let i = 0; i < BREATHS; i++) {
    timers.push(setTimeout(() => { status.textContent = `Breathe in (${i + 1} of ${BREATHS})`; }, i * (IN + OUT)));
    timers.push(setTimeout(() => { status.textContent = 'Breathe out'; }, i * (IN + OUT) + IN));
  }
  timers.push(setTimeout(() => stopBreath(true), BREATHS * (IN + OUT)));
}
btn.addEventListener('click', () => (btn.getAttribute('aria-pressed') === 'true' ? stopBreath(false) : startBreath()));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && btn.getAttribute('aria-pressed') === 'true') stopBreath(false); });

const zoom = { s: 1 };
function applyZoom() {
  if (!heroCut) return;
  const [ox, oy] = heroCut.origin;
  heroCut.g.setAttribute('transform', `translate(${ox} ${oy}) scale(${zoom.s}) translate(${-ox} ${-oy})`);
}
function heroScroll() {
  const far = () => { const [ox, oy] = heroCut.origin; return Math.max(Math.hypot(ox, oy), Math.hypot(heroCut.W - ox, oy), Math.hypot(ox, heroCut.H - oy), Math.hypot(heroCut.W - ox, heroCut.H - oy)) / (heroCut.depth * 0.85); };
  const fly = { p: 0 };
  const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: hero, start: 'top top', end: () => '+=' + Math.round(innerHeight * 1.3), pin: pin, scrub: true, invalidateOnRefresh: true } });
  tl.to(hero.querySelectorAll('.hero__title, .hero__foot'), { y: () => -innerHeight * 0.08, autoAlpha: 0, duration: 0.22, stagger: 0.04, ease: 'power1.in' }, 0)
    .fromTo(zoom, { s: 1 }, { s: far, duration: 1, ease: 'power3.in', onUpdate: applyZoom, immediateRender: false }, 0.06)
    .to(heroSvg, { autoAlpha: 0, duration: 0.2 }, 0.86)
    .to(fly, { p: 1, duration: 1.06, ease: 'power1.inOut', onUpdate: () => heroSea?.fly(fly.p) }, 0);
}

/* ---------- loader: the night parts at the horizon (once per visit) ---------- */
function heroIntro(delay = 0) {
  if (!gsap) return;
  const tl = gsap.timeline({ delay });
  if (full) {
    tl.fromTo(zoom, { s: 0.9 }, { s: 1, duration: 1.8, ease: 'expo.out', onUpdate: applyZoom }, 0);
    tl.from(hero.querySelector('.hero__title'), { yPercent: 60, autoAlpha: 0, duration: 1.2, ease: 'expo.out' }, 0.15);
    tl.from(hero.querySelectorAll('.hero__foot > *'), { y: 28, autoAlpha: 0, duration: 1.1, stagger: 0.08, ease: 'expo.out' }, 0.3);
  } else tl.from(hero.querySelectorAll('.hero__title, .hero__foot'), { autoAlpha: 0, duration: 0.8 }, 0);
}
function runLoader() {
  const L = document.querySelector('.loader');
  if (!full || root.classList.contains('no-loader')) { root.classList.add('no-loader'); return Promise.resolve(false); }
  L.style.pointerEvents = 'auto'; lenis?.stop(); root.style.overflow = 'hidden';
  const line = L.querySelector('.loader__line'); const setP = (v) => line.style.setProperty('--p', Math.max(+line.style.getPropertyValue('--p') || 0, v));
  gsap.from(L.querySelectorAll('.loader__word'), { yPercent: 35, autoAlpha: 0, duration: 1.2, ease: 'expo.out' });
  requestAnimationFrame(() => setP(0.18));
  fontsReady.then(() => setP(0.6)); seaShown.then(() => setP(0.85));
  return new Promise((done) => {
    let gone = false;
    const go = () => {
      if (gone) return; gone = true; setP(1);
      try { sessionStorage.setItem('th-seen', '1'); } catch {}
      gsap.timeline({ delay: 0.25, onComplete: () => { root.classList.add('is-loaded'); } })
        .to(line, { autoAlpha: 0, duration: 0.3 }, 0.2)
        .to(L.querySelector('.loader__half--top'), { yPercent: -100, duration: 1.3, ease: 'power3.inOut' }, 0.15)
        .to(L.querySelector('.loader__half--bot'), { yPercent: 100, duration: 1.3, ease: 'power3.inOut' }, 0.15)
        .add(() => { L.style.pointerEvents = 'none'; root.style.overflow = ''; lenis?.start(); done(true); }, 0.6);
    };
    Promise.all([fontsReady, seaShown, new Promise((r) => setTimeout(r, 1300))]).then(go);
    setTimeout(go, 3200);
    L.addEventListener('click', go); addEventListener('keydown', go, { once: true });
  });
}

/* ---------- 3. the idea fills in as you read ---------- */
function ideaFill() {
  const h = document.querySelector('[data-fill]');
  const parts = [];
  [...h.childNodes].forEach((n) => {
    if (n.nodeType === 3) {
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach((t) => { if (!t) return; if (/^\s+$/.test(t)) { frag.append(t); return; } const s = document.createElement('span'); s.className = 'w'; s.textContent = t; frag.append(s); parts.push(s); });
      n.replaceWith(frag);
    } else parts.push(n);
  });
  if (calm) return;
  const N = parts.length;
  ScrollTrigger.create({ trigger: h, start: 'top 82%', end: 'bottom 42%', scrub: true, onUpdate: (st) => {
    const head = st.progress * (N + 3);
    parts.forEach((el, i) => { const v = Math.min(1, Math.max(0, (head - i) / 3)); if (el.classList.contains('chip')) el.style.setProperty('--s', (0.15 + 0.85 * v).toFixed(3)), el.style.opacity = v.toFixed(3); else el.style.setProperty('--o', (0.16 + 0.84 * v).toFixed(3)); });
  } });
}
function parallax() {
  if (calm) return;
  document.querySelectorAll('[data-par] img').forEach((img) => gsap.fromTo(img, { yPercent: -15 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: img.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } }));
}

/* ---------- 4. three days, timed by the tide ---------- */
const PERIOD = 12.42, HIGH0 = 18.83;              // hours between high tides; Friday's evening high
const START = 14, END = 64, NIGHTS = [[23, 30], [47, 54]], NIGHT_W = 2.6;
const DAYS = [['Friday', 'शुक्रवार'], ['Saturday', 'शनिवार'], ['Sunday', 'रविवार']];
const STOPS = [[0, '#0b1b24'], [4.8, '#0b1b24'], [5.6, '#2b3a4b'], [6.4, '#d9cdc4'], [7.6, '#e8eae2'], [11, '#eef0ea'], [15.5, '#ece4d2'], [17.6, '#e9cfb0'], [18.6, '#e2ae8c'], [19.3, '#9a4458'], [20, '#4d1529'], [21, '#16242f'], [24, '#0b1b24']];
const lum = (hex) => { const n = parseInt(hex.slice(1), 16); const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
function skyAt(hour) {
  for (let i = 1; i < STOPS.length; i++) if (hour <= STOPS[i][0]) { const [h0, c0] = STOPS[i - 1], [h1, c1] = STOPS[i]; return gsap.utils.interpolate(c0, c1, (hour - h0) / (h1 - h0)); }
  return STOPS[0][1];
}
const toHex = (c) => { const m = c.match(/\d+(\.\d+)?/g); if (!m) return c; return '#' + m.slice(0, 3).map((v) => Math.round(+v).toString(16).padStart(2, '0')).join(''); };
const hhmm = (abs) => { const t = ((abs % 24) + 24) % 24; let h = Math.floor(t), m = Math.floor((t - h) * 60); return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); };

function days() {
  const sec = document.querySelector('.days'), dpin = sec.querySelector('.days__pin'), svg = sec.querySelector('.tide'), track = sec.querySelector('.days__track');
  const clock = sec.querySelector('.days__clock'), en = sec.querySelector('.days__en'), hi = sec.querySelector('.days__hi');
  const whatB = sec.querySelector('.days__what b'), whatS = sec.querySelector('.days__what span');
  const photos = [...sec.querySelectorAll('.days__photos figure')];
  const moments = [];
  sec.querySelectorAll('.dl').forEach((a, di) => a.querySelectorAll('li').forEach((li) => moments.push({ abs: +a.dataset.off + +li.dataset.t, day: di, time: li.querySelector('time').textContent, title: li.querySelector('b').textContent, text: li.querySelector('span').textContent, tide: li.classList.contains('is-tide') })));
  // x in "hour widths": nights are squeezed so the weekend reads as days
  const segs = []; { let a = START; for (const [n0, n1] of NIGHTS) { segs.push([a, n0, 1]); segs.push([n0, n1, NIGHT_W / (n1 - n0)]); a = n1; } segs.push([a, END, 1]); }
  let hourW = 140, padL = 0, mx = 0, span = 0, groups = [];
  const xOf = (t) => { let x = 0; for (const [a, b, k] of segs) { if (t <= a) break; x += (Math.min(t, b) - a) * k; } return padL + x * hourW; };
  const tOf = (x) => { let rem = (x - padL) / hourW; for (const [a, b, k] of segs) { const w = (b - a) * k; if (rem <= w) return a + rem / k; rem -= w; } return END; };
  const inNight = (t) => NIGHTS.some(([a, b]) => t > a && t < b);
  function build() {
    const W = innerWidth, H = track.clientHeight;
    hourW = W >= 900 ? Math.min(170, Math.max(112, W / 10.5)) : 74;
    mx = Math.round(W * (W >= 900 ? 0.36 : 0.22)); track.style.setProperty('--mx', mx + 'px');
    padL = mx; span = xOf(END) - xOf(START);
    const total = xOf(END) + W;
    svg.setAttribute('width', total); svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${total} ${H}`); svg.replaceChildren();
    const mid = H * 0.68, amp = H * 0.12, base = H - 26;
    const lvl = (t) => Math.cos((2 * Math.PI * (t - HIGH0)) / PERIOD);
    const y = (t) => mid - lvl(t) * amp;
    for (let h = Math.ceil(START); h <= END; h++) { if (inNight(h)) continue; const X = xOf(h); svg.appendChild(mk('line', { x1: X, x2: X, y1: base - 6, y2: base + 2, class: 't-tick' })); if (h % (W >= 900 ? 2 : 3) === 0) { const tx = mk('text', { x: X, y: H - 6, 'text-anchor': 'middle', class: 't-hour' }); tx.textContent = hhmm(h); svg.appendChild(tx); } }
    let d = ''; for (let i = 0; i <= 900; i++) { const t = START + ((END - START) * i) / 900; d += (i ? 'L' : 'M') + xOf(t).toFixed(1) + ' ' + y(t).toFixed(1); }
    svg.appendChild(mk('path', { d: `${d}L${xOf(END)} ${base}L${xOf(START)} ${base}Z`, class: 't-water' }));
    svg.appendChild(mk('path', { d, class: 't-line' }));
    { const tx = mk('text', { x: xOf(END) + 48, y: H * 0.2, class: 't-night' }); tx.textContent = 'Then home, a little quieter.'; svg.appendChild(tx); }
    NIGHTS.forEach(([a, b]) => { const tx = mk('text', { x: (xOf(a) + xOf(b)) / 2, y: H * 0.2, 'text-anchor': 'middle', class: 't-night' }); tx.textContent = 'Night'; svg.appendChild(tx); });
    for (let k = -2; k <= 6; k++) for (const off of [0, PERIOD / 2]) {
      const t = HIGH0 + k * PERIOD + off; if (t < START + 0.3 || t > END - 0.3 || inNight(t)) continue;
      if (!off && moments.some((m) => Math.abs(m.abs - t) < 0.7)) continue;
      const tx = mk('text', { x: xOf(t), y: off ? y(t) + 22 : y(t) - 12, 'text-anchor': 'middle', class: 't-tag' }); tx.textContent = (off ? 'Low ' : 'High ') + hhmm(t); svg.appendChild(tx);
    }
    const rowY = [H * 0.1, H * 0.34], rowEnd = [-1e9, -1e9]; groups = [];
    moments.forEach((m) => {
      const X = xOf(m.abs), g = mk('g', { class: 't-g' });
      const t1 = mk('text', { x: X + 10, y: 0, class: 't-lab-time' }); t1.textContent = m.time;
      const t2 = mk('text', { x: X + 10, y: 0, class: 't-lab' }); t2.textContent = m.title;
      g.append(t1, t2); svg.appendChild(g);
      const w = Math.max(t1.getComputedTextLength(), t2.getComputedTextLength()) + 26;
      let r = X >= rowEnd[0] ? 0 : X >= rowEnd[1] ? 1 : rowEnd[0] <= rowEnd[1] ? 0 : 1;
      rowEnd[r] = X + w;
      t1.setAttribute('y', rowY[r]); t2.setAttribute('y', rowY[r] + 21);
      g.insertBefore(mk('line', { x1: X, x2: X, y1: rowY[r] - 12, y2: y(m.abs), class: 't-stem' }), t1);
      g.appendChild(mk('circle', { cx: X, cy: y(m.abs), r: m.tide ? 6.5 : 5.5, class: 't-dot' + (m.tide ? ' is-tide' : '') }));
      groups.push(g);
    });
  }
  let lastDay = -1, lastCur = -2, lastHex = '';
  function show(p) {
    const xNow = xOf(START) + p * span, t = tOf(xNow);
    svg.style.transform = `translate3d(${(mx - xNow).toFixed(1)}px,0,0)`;
    clock.textContent = hhmm(t);
    const day = t < 30 ? 0 : t < 54 ? 1 : 2;
    if (day !== lastDay) { lastDay = day; en.textContent = DAYS[day][0]; hi.textContent = DAYS[day][1]; photos.forEach((f, i) => f.classList.toggle('is-on', i === day)); }
    let cur = -1; moments.forEach((m, i) => { if (m.abs <= t + 0.05) cur = i; });
    const night = inNight(t);
    const key = night ? -3 : cur;
    if (key !== lastCur) {
      lastCur = key;
      if (night) { whatB.textContent = 'Night'; whatS.textContent = 'The sea keeps going without you.'; }
      else if (cur < 0) { whatB.textContent = 'On the way'; whatS.textContent = 'The ferry, then the coast road.'; }
      else { whatB.textContent = moments[cur].title; whatS.textContent = moments[cur].text; }
      groups.forEach((g, i) => g.classList.toggle('is-past', i < cur));
    }
    const bg = toHex(skyAt(((t % 24) + 24) % 24));
    if (bg !== lastHex) { lastHex = bg; const L = lum(bg); root.style.setProperty('--bg', bg); root.style.setProperty('--fg', L < 0.22 ? '#e8ece6' : '#0e2730'); }
  }
  build(); show(0);
  ScrollTrigger.create({ trigger: dpin, start: 'top top', end: () => '+=' + Math.round(span), pin: true, scrub: true, invalidateOnRefresh: true,
    onRefreshInit: () => build(), onRefresh: (st) => show(st.progress),
    onUpdate: (st) => show(st.progress), onToggle: (st) => { if (st.isActive) gsap.killTweensOf(root); } });
}

/* ---------- 5. the house, pack list, page colour, night ---------- */
function house() {
  const f = document.querySelector('.house__slit');
  if (calm) return;
  gsap.fromTo(f, { '--cy': '44%', '--cx': '10%', '--cr': '8px', '--cs': 1.3 }, { '--cy': '0%', '--cx': '0%', '--cr': '0px', '--cs': 1, ease: 'none', scrollTrigger: { trigger: f, start: 'top 95%', end: 'top 5%', scrub: true } });
}
function pack() {
  document.querySelectorAll('.pack__leave li').forEach((li) => {
    const sp = li.querySelector('span');
    ScrollTrigger.create({ trigger: li, start: 'top 72%', once: true, onEnter: () => { li.classList.add('is-out'); gsap.to(sp, { '--x': '100%', duration: calm ? 0.01 : 0.9, ease: 'power2.inOut' }); } });
  });
}
function sky() {
  const set = (bg, fg) => gsap.to(root, { '--bg': bg, '--fg': fg, duration: calm ? 0.3 : 0.8, ease: 'power1.out', overwrite: 'auto' });
  ScrollTrigger.create({ trigger: hero, start: 'top top', end: 'bottom 50%', onToggle: (s) => s.isActive && set('#eef0ea', '#0e2730') });
  document.querySelectorAll('[data-sky]').forEach((s) => ScrollTrigger.create({ trigger: s, start: 'top 55%', end: 'bottom 55%', onToggle: (st) => st.isActive && set(s.dataset.sky, s.dataset.ink) }));
}
let nightCut = null, nightSea = null;
function layoutNight() {
  const box = document.querySelector('.night__cut'), svg = box.querySelector('.night__veil');
  const W = box.clientWidth, H = box.clientHeight, pad = parseFloat(getComputedStyle(box.querySelector('.night__line')).left) || 24;
  const line = box.querySelector('.night__line').getBoundingClientRect(), top = box.getBoundingClientRect().top;
  const area = { left: pad, top: H * 0.1, width: W - pad * 2, height: Math.max(120, line.top - top - H * 0.16) };
  nightCut = buildCut(svg, area, ['ठहराव'], { align: 'center' });
  const r0 = nightCut.rows[0], horizon = r0.top + r0.h * 0.62;
  nightSea?.frame(horizon / H, placeLight(nightCut, W * 0.38, r0.top + r0.h * 0.3));
}

/* ---------- start ---------- */
const loading = runLoader();
fontsReady.then(() => {
  layoutHero();
  try { nightSea = createSea(document.querySelector('.night__sea'), { night: true, calm }); } catch (e) { console.warn(e); }
  layoutNight();
  ideaFill();
  if (full) { root.classList.add('has-track'); heroScroll(); }
  parallax();
  if (full) days();
  house(); pack(); sky();
  ScrollTrigger?.refresh();
  loading.then((shown) => heroIntro(shown ? 0 : 0.05));
  let rt, lastW = innerWidth;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => {
    if (phone() && Math.abs(innerWidth - lastW) < 2) return; // phone toolbars: height only, leave the layout alone
    lastW = innerWidth; layoutHero(); applyZoom(); layoutNight(); ScrollTrigger.refresh();
  }, 200); });
});
