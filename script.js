/* Thehrav: a design concept by U Scale. Motion from the Web Studio kit (motion.js), plus the
   three site-specific pieces: day tabs, the tide charts (G2) and the breath guide (G1). */
import { initMotion, motionMode } from './motion.js';
import { createSea } from './sea.js';

const { gsap, ScrollTrigger, SplitText, Lenis } = window;
const motion = initMotion({ gsap, ScrollTrigger, SplitText, Lenis });
const calm = motionMode() !== 'full';

/* ---------- day tabs (arrow keys move between them) ---------- */
const tabs = [...document.querySelectorAll('[role="tab"]')];
function select(tab, focus) {
  tabs.forEach((t) => {
    const on = t === tab;
    t.setAttribute('aria-selected', on ? 'true' : 'false');
    t.tabIndex = on ? 0 : -1;
    const panel = document.getElementById(t.getAttribute('aria-controls'));
    panel.hidden = !on;
    panel.classList.toggle('is-in', on);
  });
  if (focus) tab.focus();
  drawAll();
  motion.refresh?.();
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => select(t, false));
  t.addEventListener('keydown', (e) => {
    const n = tabs.length;
    if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      const j = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + n) % n;
      select(tabs[j], true);
    }
  });
});

/* ---------- tide charts (G2): one curve per day, the plan's moments marked on it ---------- */
const PERIOD = 12.42; // hours between two high tides
const NS = 'http://www.w3.org/2000/svg';
const el = (name, attrs) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const hh = (t) => { let h = Math.floor(t), m = Math.round((t - h) * 60); if (m === 60) { h++; m = 0; } return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); };

function draw(day) {
  const box = day.querySelector('.chart');
  if (!box || day.hidden) return;
  const W = box.clientWidth, H = box.clientHeight; if (!W) return;
  const from = +day.dataset.from, to = +day.dataset.to, high = +day.dataset.high;
  const padT = 22, padB = 40, step = W < 560 ? 4 : 2;
  const x = (t) => ((t - from) / (to - from)) * W;
  const level = (t) => Math.cos((2 * Math.PI * (t - high)) / PERIOD); // 1 = high, -1 = low
  const y = (t) => padT + ((1 - level(t)) / 2) * (H - padT - padB);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
  for (let h = Math.ceil(from); h <= to; h += step) {
    svg.appendChild(el('line', { x1: x(h), x2: x(h), y1: padT - 10, y2: H - padB + 4, class: 'c-grid' }));
    const lab = el('text', { x: x(h), y: H - 4, 'text-anchor': h === from ? 'start' : 'middle', class: 'c-hour' }); lab.textContent = hh(h); svg.appendChild(lab);
  }
  let d = '';
  for (let i = 0; i <= 120; i++) { const t = from + ((to - from) * i) / 120; d += (i ? 'L' : 'M') + x(t).toFixed(1) + ' ' + y(t).toFixed(1); }
  svg.appendChild(el('path', { d: `${d}L${W} ${H - padB}L0 ${H - padB}Z`, class: 'c-water' }));
  const line = el('path', { d, class: 'c-line' }); svg.appendChild(line);
  for (let k = -3; k <= 3; k++) {
    for (const off of [0, PERIOD / 2]) {
      const tt = high + k * PERIOD + off;
      if (tt < from + 0.4 || tt > to - 0.4) continue;
      const tag = el('text', { x: Math.min(Math.max(x(tt), 34), W - 34), y: off ? y(tt) + 17 : y(tt) - 9, 'text-anchor': 'middle', class: 'c-tag' });
      tag.textContent = (off ? 'Low ' : 'High ') + hh(tt); svg.appendChild(tag);
    }
  }
  day.querySelectorAll('.plan li').forEach((li) => {
    const t = +li.dataset.t;
    const dot = el('circle', { cx: x(t), cy: y(t), r: 6, class: 'c-dot' + (li.classList.contains('is-tide') ? ' is-tide' : '') });
    svg.appendChild(dot); li._dot = dot;
  });
  box.replaceChildren(svg);
  // the curve draws itself the first time a day is shown
  if (!calm && !day._drawn && gsap) {
    day._drawn = true;
    const len = line.getTotalLength();
    gsap.fromTo(line, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1.6, ease: 'power2.inOut' });
    gsap.from(svg.querySelectorAll('.c-dot, .c-tag'), { autoAlpha: 0, scale: 0.4, transformOrigin: 'center', duration: 0.5, stagger: 0.06, delay: 0.5 });
  }
}
function drawAll() { document.querySelectorAll('.day').forEach(draw); }
document.querySelectorAll('.plan li').forEach((li) => {
  li.tabIndex = 0;
  const on = () => { li._dot?.classList.add('is-on'); li._dot?.setAttribute('r', 9); };
  const off = () => { li._dot?.classList.remove('is-on'); li._dot?.setAttribute('r', 6); };
  li.addEventListener('mouseenter', on); li.addEventListener('focus', on);
  li.addEventListener('mouseleave', off); li.addEventListener('blur', off);
});
// draw when the section first comes into view, so the curve animates where people can see it
const daysSection = document.getElementById('days');
new IntersectionObserver((entries, obs) => { if (entries.some((e) => e.isIntersecting)) { drawAll(); obs.disconnect(); } }, { rootMargin: '0px 0px -25% 0px' }).observe(daysSection);
let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { document.querySelectorAll('.day').forEach((d) => { d._drawn = true; }); drawAll(); }, 150); });

/* ---------- G1: the live sea, the entrance (M16) and the breath guide ---------- */
const hero = document.querySelector('.hero');
const btn = document.getElementById('breathe'), status = document.getElementById('breath-status');
let sea = null, seaReady;
const seaFirst = new Promise((res) => { seaReady = res; });
try {
  sea = createSea(document.querySelector('.hero__sea'), {
    calm,
    onFirstFrame() { hero.classList.add('has-sea'); seaReady(); },
    onBreath(b) { btn.style.setProperty('--b', b.toFixed(3)); },
  });
} catch (e) { console.warn('sea fallback to photo', e); }
if (!sea) seaReady();

const heroText = () => {
  if (!gsap) return;
  const title = document.querySelector('.hero__title');
  const tl = gsap.timeline();
  if (!calm && SplitText) {
    const split = SplitText.create(title, { type: 'lines', mask: 'lines', linesClass: 'ln' });
    tl.from(split.lines, { yPercent: 110, duration: 1.2, stagger: 0.09, ease: 'expo.out', onComplete: () => split.revert() });
  } else tl.from(title, { autoAlpha: 0, duration: 0.8 });
  tl.from('.hero__say > *, .hero__facts li', { autoAlpha: 0, y: calm ? 0 : 26, duration: 1, stagger: 0.07, ease: 'expo.out' }, calm ? 0.1 : 0.45);
};

const root = document.documentElement;
let seen = false; try { seen = sessionStorage.getItem('th-intro') === '1'; } catch {}
if (seen || calm || !gsap) {
  root.classList.add('no-intro');
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(heroText);
} else {
  const intro = document.querySelector('.intro'), bar = intro.querySelector('.intro__bar');
  const markIn = intro.querySelector('.intro__mark'), markHead = document.querySelector('.top .mark');
  let p = 0.08; const setP = (v) => { p = Math.max(p, v); bar.style.setProperty('--p', p); };
  setP(0.12);
  gsap.from(markIn.children, { yPercent: 110, duration: 1, stagger: 0.12, ease: 'expo.out' });
  const fontsDone = (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => setP(0.55));
  const minTime = new Promise((r) => setTimeout(r, 1300));
  let done = false;
  const finish = () => {
    if (done) return; done = true; setP(1);
    try { sessionStorage.setItem('th-intro', '1'); } catch {}
    // the mark flies into the header (FLIP), while the page drains away like a falling tide
    const a = markIn.getBoundingClientRect(), b = markHead.getBoundingClientRect();
    const clone = markIn.cloneNode(true); clone.className = 'intro__mark intro__fly';
    Object.assign(clone.style, { position: 'fixed', left: a.left + 'px', top: a.top + 'px', margin: 0, zIndex: 90, transformOrigin: '0 0' });
    document.body.appendChild(clone); markIn.style.visibility = 'hidden'; markHead.style.visibility = 'hidden';
    const s = b.height / a.height;
    const tl = gsap.timeline({ onComplete: () => { clone.remove(); markHead.style.visibility = ''; root.classList.add('is-intro-done'); } });
    tl.to(bar, { autoAlpha: 0, duration: 0.25 }, 0)
      .to(intro, { clipPath: 'inset(100% 0% 0% 0%)', duration: 1.05, ease: 'power3.inOut' }, 0.1)
      .to(clone, { x: b.left - a.left, y: b.top - a.top, scale: s, duration: 1.05, ease: 'power3.inOut' }, 0.1)
      .add(heroText, 0.55);
  };
  Promise.all([fontsDone, seaFirst.then(() => setP(0.9)), minTime]).then(finish);
  setTimeout(finish, 2600); // never hold anyone longer than this
  intro.addEventListener('click', finish); addEventListener('keydown', finish, { once: true });
}

// breathe with the sea: six slow breaths, in over 4 s as the swell rises, out over 6 s as it falls
const idle = status.textContent, BREATHS = 6, IN = 4000, OUT = 6000;
let timers = [];
const clear = () => { timers.forEach(clearTimeout); timers = []; };
const label = btn.querySelector('.breath-label');
function stop(done) {
  clear(); sea?.guide(false); hero.classList.remove('is-guiding'); btn.setAttribute('aria-pressed', 'false'); label.textContent = 'Breathe with the sea';
  status.textContent = done ? 'That was six breaths. Stay as long as you like.' : idle;
}
function start() {
  clear(); sea?.guide(true); hero.classList.add('is-guiding'); btn.setAttribute('aria-pressed', 'true'); label.textContent = 'Stop';
  for (let i = 0; i < BREATHS; i++) {
    timers.push(setTimeout(() => { status.textContent = `Breathe in (${i + 1} of ${BREATHS})`; }, i * (IN + OUT)));
    timers.push(setTimeout(() => { status.textContent = 'Breathe out'; }, i * (IN + OUT) + IN));
  }
  timers.push(setTimeout(() => stop(true), BREATHS * (IN + OUT)));
}
btn.addEventListener('click', () => (btn.getAttribute('aria-pressed') === 'true' ? stop(false) : start()));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && btn.getAttribute('aria-pressed') === 'true') stop(false); });
