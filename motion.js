// Studio motion kit: the M-series as one module, with the review-machine override and calm mode.
// Pass in the libraries (bundled imports or globals), then mark elements with data-m:
//
//   import gsap from 'gsap'; import { ScrollTrigger } from 'gsap/ScrollTrigger';
//   import { SplitText } from 'gsap/SplitText'; import Lenis from 'lenis';
//   import { initMotion } from './motion.js';
//   initMotion({ gsap, ScrollTrigger, SplitText, Lenis });
//
//   <h2 data-m="lines">…</h2>            M1 line reveal (masks reverted after, so letters never clip)
//   <figure class="media" data-m="unveil"><img …></figure>   M3 image unveil
//   <ul data-m="rise">…</ul>              M5 stagger rise of the children
//   <span data-m="count" data-to="18" data-suffix="+">0</span>   M6 count-up (give it a picture!)
//   <hr data-m="hairline">                M7 hairline draw
//   <div data-m="stack"><article>…</article>…</div>           M8 sticky stack (phones too)
//   <section data-bg="#12302c" data-fg="#f4f2ee">             M11 background morph
//   <header data-m="header">              M14 solid after 40px, hides down, returns up
//
// Put data-m on a STATIC wrapper, never on an element whose class a framework (React) controls:
// the re-render wipes inline state and the block goes blank.
//
// Modes: 'full' (default), 'calm' (prefers-reduced-motion: fades, counts, colour, no travel or smooth
// scroll), 'off' (?motion=off only). ?motion=full forces full on machines with animation effects off
// (stored in localStorage); ?motion=auto clears the override.

export function motionMode() {
  let forced = null;
  try {
    const q = new URLSearchParams(location.search).get('motion');
    if (q === 'auto') localStorage.removeItem('ws-motion');
    else if (q === 'full' || q === 'off' || q === 'calm') localStorage.setItem('ws-motion', q);
    forced = localStorage.getItem('ws-motion');
  } catch { /* storage blocked: fall through */ }
  if (forced) return forced;
  return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'calm' : 'full';
}

export function initMotion({ gsap, ScrollTrigger, SplitText, Lenis, root = document } = {}) {
  const mode = motionMode();
  document.documentElement.dataset.motion = mode;
  if (mode === 'off' || !gsap) return { mode };
  gsap.registerPlugin(...[ScrollTrigger, SplitText].filter(Boolean));
  gsap.defaults({ ease: 'expo.out', duration: 1.1 });
  ScrollTrigger.config({ ignoreMobileResize: true });
  const full = mode === 'full';
  const $ = (sel, el = root) => [...el.querySelectorAll(sel)];
  const once = (el, vars) => ({ trigger: el, start: 'top 85%', once: true, ...vars });

  // Smooth scroll on desktop pointers only; native momentum on touch.
  let lenis = null;
  if (full && Lenis && matchMedia('(pointer: fine)').matches) {
    lenis = new Lenis({ lerp: 0.085, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  // M1 line reveal: after fonts load, masks padded, split reverted on complete.
  const lines = () => $('[data-m="lines"]').forEach(el => {
    if (!full || !SplitText) { gsap.from(el, { autoAlpha: 0, duration: 0.8, scrollTrigger: once(el) }); return; }
    const split = SplitText.create(el, { type: 'lines', mask: 'lines', linesClass: 'ln', autoSplit: false });
    split.masks?.forEach(m => m.classList.add('ln-mask'));
    gsap.from(split.lines, { yPercent: 110, stagger: 0.08, scrollTrigger: once(el), onComplete: () => split.revert() });
  });
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { lines(); ScrollTrigger.refresh(); });

  // M3 image unveil (decode first so the reveal never shows a half-loaded image).
  $('[data-m="unveil"]').forEach(el => {
    const img = el.querySelector('img, video');
    const go = () => {
      if (!full) { gsap.from(el, { autoAlpha: 0, duration: 0.9, scrollTrigger: once(el) }); return; }
      const tl = gsap.timeline({ scrollTrigger: once(el) });
      tl.fromTo(el, { clipPath: 'inset(10% round 12px)' }, { clipPath: 'inset(0% round 0px)', duration: 1.3 });
      if (img) tl.fromTo(img, { scale: 1.2 }, { scale: 1, duration: 1.6 }, 0);
    };
    img && img.decode ? img.decode().then(go, go) : go();
  });

  // M5 stagger rise of children.
  $('[data-m="rise"]').forEach(el => {
    gsap.from(el.children, { autoAlpha: 0, y: full ? 32 : 0, stagger: 0.06, duration: 0.9, scrollTrigger: once(el) });
  });

  // M6 count-up: kept in calm mode (it's information, not travel).
  $('[data-m="count"]').forEach(el => {
    const to = parseFloat(el.dataset.to || el.textContent) || 0;
    const dec = (String(el.dataset.to || '').split('.')[1] || '').length;
    const obj = { v: 0 }; const suf = el.dataset.suffix || ''; const pre = el.dataset.prefix || '';
    el.textContent = pre + (0).toFixed(dec) + suf;
    gsap.to(obj, { v: to, duration: 1.6, ease: 'power2.out', scrollTrigger: once(el, { start: 'top 60%' }),
      onUpdate: () => { el.textContent = pre + obj.v.toFixed(dec) + suf; } });
  });

  // M7 hairline draw.
  $('[data-m="hairline"]').forEach(el => {
    gsap.fromTo(el, { scaleX: 0, transformOrigin: 'left center' }, { scaleX: 1, duration: 1.2, ease: 'power3.inOut', scrollTrigger: once(el) });
  });

  // M8 sticky stack: each card pins near the top; the one underneath shrinks and dims as the next arrives.
  $('[data-m="stack"]').forEach(stack => {
    const cards = [...stack.children];
    cards.forEach((c, i) => {
      c.style.position = 'sticky';
      c.style.top = `calc(var(--header-h, 64px) + ${16 + i * 8}px)`;
      if (!full || i === cards.length - 1) return;
      gsap.to(c, { scale: 0.92, opacity: 0.6, ease: 'none',
        scrollTrigger: { trigger: cards[i + 1], start: 'top bottom', end: 'top 20%', scrub: true } });
    });
  });

  // M11 background morph between light and dark sections.
  const body = document.body;
  $('[data-bg]').forEach(sec => {
    ScrollTrigger.create({ trigger: sec, start: 'top 60%', end: 'bottom 60%',
      onToggle: s => s.isActive && gsap.to(body, { backgroundColor: sec.dataset.bg, color: sec.dataset.fg || '', duration: full ? 0.6 : 0.3, ease: 'power1.out', overwrite: true }) });
  });

  // M14 header: solid after 40px, hides on the way down, returns on the way up.
  $('[data-m="header"]').forEach(h => {
    let last = 0;
    ScrollTrigger.create({ start: 0, end: 'max', onUpdate: s => {
      const y = s.scroll();
      h.classList.toggle('is-solid', y > 40);
      if (full) h.classList.toggle('is-hidden', y > last && y > 200);
      last = y;
    } });
  });

  return { mode, lenis, refresh: () => ScrollTrigger.refresh() };
}
