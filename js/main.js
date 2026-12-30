import { t as tr, locale, translate, initLang, placeBefore } from './i18n.js';   // first: the page is translated before anything reads it
import { createHero } from './hero.js';
import { createLifecycle } from './lifecycle.js';
import { createDevCycle } from './devcycle.js';
import { touchView } from './touch-view.js';
import { createCommuters, MODES, clock } from './commuters.js';
import { createTorxa } from './torxa.js';
import { createSound } from './sound.js';
import { SONGS, sectionsOf } from './songs.js';
import { createRoutes } from './routes.js';
import { initGlobes } from './globes.js';
import { initPlaces } from './places.js';
import { light, small, thumb, lightenImages } from './device.js';

const { gsap, ScrollTrigger, Lenis } = window;
gsap.registerPlugin(ScrollTrigger);
document.documentElement.classList.add('js');

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const isDesktop = () => window.innerWidth > 820;
// the phone layout of the two animated diagrams (same query in css/style.css)
const slimCycle = window.matchMedia('(max-width: 900px), (pointer: coarse) and (max-height: 500px)');
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
lightenImages();

/* ------------------------------------------------------------------ */
/* smooth scroll                                                       */
/* ------------------------------------------------------------------ */
const lenis = new Lenis({ lerp: reduced ? 1 : 0.095, smoothWheel: !reduced, wheelMultiplier: 0.95 });
lenis.stop();
window.lenis = lenis;
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((t) => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);

// images above a project can still land after the menu's glide has ended and push it away;
// it is held in place until the visitor moves
let landed = null;
const stay = () => {
  if (!landed || Math.abs(window.scrollY - landed()) <= 4) return;
  lenis.resize();
  lenis.scrollTo(landed(), { immediate: true, force: true });
};
ScrollTrigger.addEventListener('refresh', stay);
['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((t) => window.addEventListener(t, () => { landed = null; }, { capture: true, passive: true }));

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const id = a.getAttribute('href');
  // "Work" lands on the hero where the cube has come apart into the index
  const target = id === '#top' ? 0
    : id === '#work' && heroPin ? heroPin.start + (heroPin.end - heroPin.start) * (HERO_SPLIT + 0.2)
    : $(id);
  if (target === null) return;
  e.preventDefault();
  // a project picked from the menu, a quick jump, a skill or the globe lands on its opening screen already unfolded: the end of its pin,
  // read again on every use because the page above it can still grow
  const opener = a.matches('.cm-item, .jump a, .menu-overlay__jump a, .meter__links a, .places a') && openers.get(target);
  const spot = () => (opener ? opener.start + (opener.end - opener.start) * OPENER_FULL : target);
  const off = () => (opener ? window.scrollY - spot() : target.getBoundingClientRect().top);
  document.body.classList.remove('menu-open');
  // lazy images and the life-cycle model grow the page mid-flight on long jumps,
  // so settle onto the section once the first glide ends
  let tries = 0;
  const go = (duration) => lenis.scrollTo(spot(), {
    duration, easing: (x) => 1 - Math.pow(1 - x, 4),
    onComplete: () => {
      if (target instanceof Element && Math.abs(off()) > 4 && tries++ < 3) go(0.9);
      else if (opener) { landed = spot; stay(); }
    },
  });
  landed = null;
  go(1.8);
});

/* ------------------------------------------------------------------ */
/* WebGL hero                                                          */
/* ------------------------------------------------------------------ */
let hero = null;
try { hero = createHero($('#gl')); }
catch (err) { console.warn('WebGL unavailable', err); $('#gl').style.display = 'none'; }

/* ------------------------------------------------------------------ */
/* sound: a theme song per section, stone scraping on the cube         */
/* ------------------------------------------------------------------ */
const sound = createSound($('.player'));
if (hero) hero.setStone(sound);
// the note that opens the page (index.html) asks whether to listen
window.onNote = (v) => sound.turn(v === 'on');

function initSound() {
  // each song lasts until the next one's section takes over the screen, at the same moment as the
  // chapter name in the HUD; sections without a song of their own keep the one before
  const songs = SONGS.filter((s) => s.file).flatMap(sectionsOf);
  const ids = $$('[data-chapter]').map((el) => el.id).filter((id) => songs.includes(id));   // in page order
  const starts = [];
  // by position, not by event, so a long jump past several sections lands on the right song
  const set = (scroll) => sound.show(ids[starts.filter((t) => scroll > t.start).length]);
  sound.show(ids[0]);
  ids.slice(1).forEach((id) => {
    starts.push(ScrollTrigger.create({
      trigger: `#${id}`, start: 'top 50%',
      onEnter: (self) => set(self.scroll()),
      onLeaveBack: (self) => set(self.scroll()),
    }));
  });
}

/* ------------------------------------------------------------------ */
/* text splitting                                                      */
/* ------------------------------------------------------------------ */
function splitChars(el) {
  const frag = document.createDocumentFragment();
  [...el.childNodes].forEach((node) => {
    if (node.nodeType === 3) {
      node.textContent.split(/(\s+)/).forEach((word) => {
        if (!word) return;
        if (/^\s+$/.test(word)) { frag.appendChild(document.createTextNode(' ')); return; }
        const w = document.createElement('span');
        w.style.whiteSpace = 'nowrap';
        w.style.display = 'inline-block';
        [...word].forEach((ch) => {
          const wrap = document.createElement('span');
          wrap.className = 'char-wrap';
          const c = document.createElement('span');
          c.className = 'split-char';
          c.textContent = ch;
          wrap.appendChild(c);
          w.appendChild(wrap);
        });
        frag.appendChild(w);
      });
    } else if (node.nodeName === 'BR') {
      frag.appendChild(node.cloneNode());
    } else {
      const wrap = document.createElement('span');
      wrap.className = 'char-wrap';
      const c = document.createElement('span');
      c.className = 'split-char';
      c.appendChild(node.cloneNode(true));
      wrap.appendChild(c);
      frag.appendChild(wrap);
    }
  });
  el.innerHTML = '';
  el.appendChild(frag);
  return $$('.split-char', el);
}

const escText = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function splitWords(el, cls = 'split-word', wrapIt = true) {
  const html = [];
  [...el.childNodes].forEach((node) => {
    if (node.nodeName === 'BR') { html.push('<br>'); return; }
    const text = node.textContent;
    text.split(/(\s+)/).forEach((w) => {
      if (!w) return;
      if (/^\s+$/.test(w)) html.push(' ');
      else html.push(wrapIt ? `<span class="char-wrap"><span class="${cls}">${escText(w)}</span></span>` : `<span class="${cls}">${escText(w)}</span>`);
    });
  });
  el.innerHTML = html.join('');
  return $$('.' + cls, el);
}

function splitLines(el) {
  const words = splitWords(el, 'lw', false);
  const lines = [];
  let top = null;
  words.forEach((w) => {
    const t = w.offsetTop;
    if (top === null || Math.abs(t - top) > 4) { lines.push([]); top = t; }
    lines[lines.length - 1].push(w.textContent);
  });
  el.innerHTML = lines.map((l) => `<span class="split-line"><span>${escText(l.join(' '))}</span></span>`).join('');
  return $$('.split-line > span', el);
}

/* ------------------------------------------------------------------ */
/* scramble text (HUD)                                                 */
/* ------------------------------------------------------------------ */
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#/_-';
function scramble(el, text, frames = 26) {
  if (!el || el.dataset.target === text) return;
  el.dataset.target = text;
  cancelAnimationFrame(el._raf);
  let f = 0;
  const len = Math.max(text.length, el.textContent.length);
  const step = () => {
    let out = '';
    const shown = (f / frames) * len;
    for (let i = 0; i < len; i++) {
      const ch = text[i] ?? '';
      out += i < shown ? ch : (ch === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0]);
    }
    el.textContent = out;
    if (f++ < frames) el._raf = requestAnimationFrame(step);
    else el.textContent = text;
  };
  step();
}

/* ------------------------------------------------------------------ */
/* whose the theme songs are, at the end of the page                   */
/* ------------------------------------------------------------------ */
function initRights() {
  $('.rights__list').append(...SONGS.filter((s) => s.file).map((s) => {
    const li = document.createElement('li'), title = document.createElement('b'), owner = document.createElement('span');
    title.textContent = s.section === 'top' ? `${s.by}, ${s.title}` : s.title;
    owner.textContent = s.rights || s.by;
    li.append(title, owner);
    return li;
  }));
}

/* ------------------------------------------------------------------ */
/* loader + intro                                                      */
/* ------------------------------------------------------------------ */
// only what the first two screens need; the rest lazy-loads
const preload = ['assets/img/portrait.jpg', 'assets/img/cam-cover.jpg'];
function runLoader() {
  const num = $('.loader__num');
  const bar = $('.loader__bar span');
  const status = $('.loader__status');
  const prog = { v: 0 };
  let loaded = 0;
  const total = preload.length + 1;
  const statuses = ['LOADING MODULES', 'CARVING VOIDS', 'POURING CONCRETE', 'RIGGING GANTRIES', 'READY'].map(tr);
  const target = { v: 0 };
  const bump = () => { loaded++; target.v = loaded / total; };
  preload.forEach((src) => { const i = new Image(); i.onload = i.onerror = bump; i.src = src; });
  document.fonts.ready.then(bump);

  return new Promise((resolve) => {
    const minTime = reduced ? 0 : 1.5;
    const start = performance.now();
    let last = start;
    const tick = () => {
      const now = performance.now();
      const elapsed = (now - start) / 1000;
      const dt = (now - last) / 1000;
      last = now;
      const cap = Math.min(1, elapsed / minTime || 1);
      // frame-rate independent easing toward the loaded fraction
      prog.v += (Math.min(target.v, cap) - prog.v) * (1 - Math.exp(-dt * 9));
      if (Math.min(target.v, cap) - prog.v < 0.004) prog.v = Math.min(target.v, cap);
      const p = Math.round(prog.v * 100);
      num.textContent = String(p).padStart(3, '0');
      bar.style.transform = `scaleX(${prog.v})`;
      status.textContent = statuses[Math.min(statuses.length - 1, Math.floor(prog.v * (statuses.length - 1) + 0.01))];
      if (prog.v > 0.995 && target.v >= 1) { num.textContent = '100'; resolve(); return; }
      requestAnimationFrame(tick);
    };
    tick();
    // safety: never trap the visitor behind the loader
    setTimeout(() => { target.v = 1; }, 6000);
  });
}

let ready = false;   // the page is up
const before = placeBefore();
function intro() {
  const heroChars = $$('[data-hero-split]').map(splitChars).flat();
  const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  tl.to('.loader__center', { opacity: 0, y: -20, duration: 0.4, ease: 'power2.in' })
    .to('.loader', { clipPath: 'inset(0 0 100% 0)', duration: 1.1, ease: 'expo.inOut' }, '-=0.05')
    .set('.loader', { display: 'none' })
    .add(() => {
      document.body.classList.remove('is-loading');
      window.scrollTo(0, 0);
      lenis.scrollTo(0, { immediate: true, force: true });
      lenis.start();
      ScrollTrigger.refresh();
      ready = true;
      // back to where the language was changed
      if (before) { landed = before; stay(); }
      sound.start();
    }, '-=0.6');
  if (hero) tl.to(hero.intro, { v: 1, duration: 2.6, ease: 'expo.out' }, '-=1.0');
  tl.from(heroChars, { yPercent: 115, duration: 1.4, stagger: 0.03 }, '-=2.4')
    .from('.hero__role, .hero__contact, .hero__hint', { opacity: 0, y: 20, duration: 1, stagger: 0.08 }, '-=1.2')
    .from('.hero__years', { opacity: 0, x: -30, duration: 1.2 }, '<')
    .from('.hero__ticks li', { scaleY: 0, transformOrigin: 'bottom', duration: 0.8, stagger: 0.04 }, '<')
    .from('.hero .mark', { scale: 0, rotate: 90, duration: 1, stagger: 0.06 }, '<')
    .from('.hud', { opacity: 0, duration: 1 }, '<');
}

/* ------------------------------------------------------------------ */
/* cursor                                                              */
/* ------------------------------------------------------------------ */
function initCursor() {
  if (!finePointer) return;
  const cur = $('.cursor');
  const label = $('.cursor__label');
  const dotX = gsap.quickSetter('.cursor__dot', 'x', 'px');
  const dotY = gsap.quickSetter('.cursor__dot', 'y', 'px');
  const ringX = gsap.quickTo('.cursor__ring', 'x', { duration: 0.45, ease: 'power3' });
  const ringY = gsap.quickTo('.cursor__ring', 'y', { duration: 0.45, ease: 'power3' });
  const labels = { view: tr('VIEW'), drag: tr('DRAG'), zoom: tr('ZOOM'), scrub: tr('MOVE'), top: tr('UP ↑') };
  let px = -100, py = -100;
  const evaluate = (t) => {
    // controls and the cube's pieces turn red under the mouse, and the filled disc with a word in it would turn that
    // red into cyan. The cube menu's labels stay as they are: there it is the piece that glows
    const control = t && t.closest('a, button, summary');
    cur.classList.toggle('is-hollow', control ? !control.matches('.cm-item') : document.body.classList.contains('cube-menu-hover'));
    const lensEl = t && t.closest('.lens');
    const c = t && t.closest('[data-cursor]');
    let txt = '';
    if (lensEl) txt = '';
    else if (c) txt = labels[c.dataset.cursor] || '';
    else if (document.body.classList.contains('cube-hover')) txt = tr('CLICK');
    else if (document.body.classList.contains('cube-menu-hover')) txt = tr('OPEN');
    if (txt) { label.textContent = txt; cur.classList.add('has-label'); } else cur.classList.remove('has-label');
    cur.classList.toggle('is-hover', !txt && !!(t && t.closest('a, button, summary')));
    cur.classList.toggle('is-hidden', !!lensEl && lensEl.classList.contains('is-on'));
  };
  window.addEventListener('pointermove', (e) => {
    px = e.clientX; py = e.clientY;
    dotX(px); dotY(py); ringX(px); ringY(py);
    evaluate(e.target.closest ? e.target : null);
  }, { passive: true });
  // content moves under a still pointer while scrolling
  lenis.on('scroll', () => evaluate(document.elementFromPoint(px, py)));
  window.addEventListener('pointerdown', () => cur.classList.add('is-down'));
  window.addEventListener('pointerup', () => cur.classList.remove('is-down'));
  document.addEventListener('pointerleave', () => cur.classList.add('is-hidden'));
  document.addEventListener('pointerenter', () => cur.classList.remove('is-hidden'));
}

// red glow for the HUD's controls. The rest of the site glows in CSS alone, but the HUD is blended with the page
// by difference, so a red copy lies in the control's place, unblended, and follows it (the links are magnetic)
function initHudGlow() {
  if (!finePointer) return;
  const copy = document.createElement('div');
  copy.className = 'hud-glow';
  copy.inert = true;
  document.body.appendChild(copy);
  let on = null, nav = null;
  const place = () => {
    const r = on.getBoundingClientRect();
    copy.style.width = `${r.width}px`;
    copy.style.height = `${r.height}px`;
    copy.style.transform = `translate(${r.left}px, ${r.top}px)`;
    copy.style.opacity = nav ? getComputedStyle(nav).opacity : 1;   // the links fade as they fold away
  };
  const stop = () => {
    if (!on) return;
    gsap.ticker.remove(place);
    on.classList.remove('is-glowing');
    copy.replaceChildren();
    on = null;
  };
  $$('.hud a, .hud button').forEach((el) => {
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      stop();
      on = el;
      nav = el.closest('.hud__nav');
      const twin = el.cloneNode(true), type = getComputedStyle(el);
      twin.removeAttribute('style');   // the magnetic pull is already in the place it is given
      ['fontFamily', 'fontSize', 'letterSpacing', 'lineHeight', 'textTransform'].forEach((k) => { copy.style[k] = type[k]; });
      copy.appendChild(twin);
      place();
      void copy.offsetWidth;   // so the cross is seen turning, not already turned
      gsap.ticker.add(place);
      el.classList.add('is-glowing');
    });
    el.addEventListener('pointerleave', () => { if (on === el) stop(); });
  });
}

function initMagnetic() {
  if (!finePointer) return;
  $$('.magnetic').forEach((el) => {
    const xTo = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'power3' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'power3' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - r.left - r.width / 2) * 0.3);
      yTo((e.clientY - r.top - r.height / 2) * 0.4);
    });
    el.addEventListener('pointerleave', () => { xTo(0); yTo(0); });
  });
}

/* ------------------------------------------------------------------ */
/* HUD                                                                 */
/* ------------------------------------------------------------------ */
function initHud() {
  const num = $('.hud__chapter-num');
  const name = $('.hud__chapter-name');
  const coords = $('.hud__coords-val');
  $$('[data-chapter]').forEach((sec) => {
    ScrollTrigger.create({
      trigger: sec, start: 'top 50%', end: 'bottom 50%',
      onToggle: (self) => {
        if (!self.isActive) return;
        scramble(num, sec.dataset.chapter);
        scramble(name, sec.dataset.name);
        scramble(coords, sec.dataset.coords);
      },
    });
  });
  const fill = $('.hud__progress-fill');
  ScrollTrigger.create({ start: 0, end: 'max', onUpdate: (s) => { fill.style.transform = `scaleX(${s.progress})`; } });

  const clocks = $$('.clock');
  const fmt = (tz) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz });
  const update = () => clocks.forEach((c) => { c.textContent = fmt(c.dataset.tz).format(new Date()); });
  update(); setInterval(update, 15000);

  $('.hud__menu').addEventListener('click', () => document.body.classList.toggle('menu-open'));
}

/* ------------------------------------------------------------------ */
/* past the hero, the HUD links fold into its registration mark        */
/* ------------------------------------------------------------------ */
function initNavFold() {
  const links = $('.hud__links'), cross = $('.hud__cross'), arm = $('i', cross), mark = $('.hero .mark--tr');
  const body = document.body;
  let openedAt = 0, timer = 0;
  const isOpen = () => body.classList.contains('nav-open');
  const open = (on) => {
    clearTimeout(timer);
    if (on === isOpen()) return;
    if (on) openedAt = performance.now();
    body.classList.toggle('nav-open', on);
    cross.setAttribute('aria-expanded', on);
  };

  // the mark leaves the screen with the hero: the cross rides along with it up to the links' row and stays there
  ScrollTrigger.create({
    start: 0, end: 'max',
    onUpdate: (s) => fold(s.scroll()), onRefresh: (s) => fold(s.scroll()),
  });
  function fold(scroll) {
    const past = scroll > heroPin.end + 1;
    body.classList.toggle('nav-folded', past);
    if (!past) { open(false); return; }
    const ride = Math.max(0, mark.getBoundingClientRect().top - cross.getBoundingClientRect().top);
    arm.style.setProperty('--ride', `${ride}px`);
  }

  // a mouse only has to point at it; a press works for everyone
  cross.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') open(true); });
  links.addEventListener('pointerenter', () => clearTimeout(timer));
  links.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(timer);
    timer = setTimeout(() => open(false), 350);
  });
  links.addEventListener('click', (e) => { if (e.target.closest('a')) open(false); });
  links.addEventListener('focusout', (e) => { if (e.relatedTarget && !links.contains(e.relatedTarget)) open(false); });
  cross.addEventListener('click', () => {
    // pointing at it has just opened it, so the click that follows must not shut it again
    if (isOpen() && performance.now() - openedAt < 500) return;
    open(!isOpen());
  });
  document.addEventListener('pointerdown', (e) => { if (!links.contains(e.target)) open(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !isOpen()) return;
    if (links.contains(document.activeElement)) cross.focus();
    open(false);
  });
}

/* ------------------------------------------------------------------ */
/* the mini progress bar of the projects, and their list in the phone menu */
/* ------------------------------------------------------------------ */
function initJump() {
  // the cube menu's own list, so the numbers, names and order always match it
  const items = $$('.cm-item').filter((el) => $(el.hash).matches('.project'));
  const link = (el) => {
    const a = document.createElement('a'), num = document.createElement('span'), name = document.createElement('span');
    a.href = el.hash;
    num.className = 'px'; num.textContent = $('.cm-num', el).textContent;
    name.textContent = $('.cm-name', el).textContent;
    a.append(num, name);
    return a;
  };
  $('.menu-overlay__jump').append(...items.map(link));
  $('.jump').append(...items.map((el, i) => {
    const a = link(el);
    a.lastChild.className = 'jump__name';
    a.style.setProperty('--i', i);
    // marked at the same moment as the chapter name in the HUD; its line fills until the next project takes over
    const show = (self) => {
      a.style.setProperty('--p', self.progress.toFixed(3));
      if (self.isActive) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    };
    ScrollTrigger.create({ trigger: el.hash, start: 'top 50%', end: 'bottom 50%', onUpdate: show, onToggle: show, onRefresh: show });
    return a;
  }));
}

/* ------------------------------------------------------------------ */
/* hero scroll + canvas lifecycle                                      */
/* ------------------------------------------------------------------ */
const HERO_SPLIT = 0.5;   // share of the hero pin spent disassembling; the rest holds the menu
let heroPin = null;

function initHeroScroll() {
  const canvas = $('#gl');
  const heroSt = { a: true, c: false };
  const prog = { hero: 0, cover: 0, contact: 0 };
  const sync = () => {
    const on = heroSt.a || heroSt.c;
    if (hero) hero.setRunning(on);
    canvas.style.visibility = on ? 'visible' : 'hidden';
  };
  // pinned hero: the cube disassembles along its designed stack while the page holds still,
  // the loose pieces then hold as the project menu, then About slides over it; the cube
  // reassembles as the contact section arrives
  const smooth = gsap.utils.clamp(0, 1);
  const explode = () => {
    if (!hero) return;
    const inContact = prog.contact > 0;
    hero.setExplode(inContact ? 1 - prog.contact : smooth(prog.hero / HERO_SPLIT));
    // keep the modules centred in whatever slice of the canvas is still uncovered
    hero.setShift(inContact ? -(1 - prog.contact) : prog.cover);
    const menuIn = smooth((prog.hero - HERO_SPLIT * 0.85) / 0.12) * (1 - smooth(prog.cover / 0.22));
    hero.setMenuOn(inContact ? 0 : menuIn);
  };
  heroPin = ScrollTrigger.create({
    trigger: '.hero', start: 'top top', end: '+=230%', pin: true, scrub: true,
    onUpdate: (s) => { prog.hero = s.progress; explode(); },
  });
  ScrollTrigger.create({
    trigger: '.about', start: 'top bottom', end: 'top top', scrub: true,
    onUpdate: (s) => { prog.cover = s.progress; explode(); },
    onLeave: () => { heroSt.a = false; sync(); },
    onEnterBack: () => { heroSt.a = true; sync(); },
  });
  // measured from the page top: with the pinned hero itself as trigger these resolved to after the pin
  gsap.to('.hero__folio, .hero__contact, .hero__hint', { opacity: 0, ease: 'none', scrollTrigger: { start: 0, end: () => window.innerHeight * 0.35, scrub: true, invalidateOnRefresh: true } });
  gsap.to('.hero__name', { opacity: 0.18, ease: 'none', scrollTrigger: { start: 0, end: () => window.innerHeight, scrub: true, invalidateOnRefresh: true } });

  ScrollTrigger.create({
    trigger: '.contact', start: 'top bottom', end: 'top top', scrub: true,
    onUpdate: (s) => { prog.contact = s.progress; explode(); },
    onEnter: () => { heroSt.c = true; sync(); },
    onLeaveBack: () => { heroSt.c = false; sync(); },
  });
}

/* ------------------------------------------------------------------ */
/* generic reveals                                                     */
/* ------------------------------------------------------------------ */
function initReveals() {
  $$('[data-split]').forEach((el) => {
    const type = el.dataset.split;
    if (el.closest('.p-open')) return; // handled by opener timeline
    let targets;
    if (type === 'chars') targets = splitChars(el);
    else if (type === 'words') targets = splitWords(el);
    else targets = splitLines(el);
    gsap.from(targets, {
      yPercent: 110, duration: type === 'lines' ? 1.2 : 1.1, ease: 'expo.out',
      stagger: type === 'chars' ? 0.025 : type === 'words' ? 0.06 : 0.09,
      scrollTrigger: { trigger: el, start: 'top 85%', once: true },
    });
  });

  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 90%', once: true,
    onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08, overwrite: true }),
  });

  $$('[data-clip]').forEach((el) => {
    const img = $('img', el);
    gsap.fromTo(el, { clipPath: 'inset(100% 0% 0% 0%)' }, {
      clipPath: 'inset(0% 0% 0% 0%)', duration: 1.4, ease: 'expo.inOut',
      scrollTrigger: { trigger: el, start: 'top 88%', once: true },
    });
    if (img && !img.hasAttribute('data-parallax-img')) {
      gsap.fromTo(img, { scale: 1.3 }, { scale: 1, duration: 1.8, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
    }
  });

  $$('img[data-parallax-img]').forEach((img) => {
    gsap.fromTo(img, { yPercent: -14 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: img.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } });
  });

  $$('[data-parallax]').forEach((el) => {
    const s = parseFloat(el.dataset.parallax);
    gsap.fromTo(el, { y: () => -s * window.innerHeight }, { y: () => s * window.innerHeight, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true, invalidateOnRefresh: true } });
  });

  $$('[data-scrub-text]').forEach((el) => {
    const words = splitWords(el, 'sw', false);
    gsap.to(words, {
      opacity: 1, stagger: 0.1, ease: 'none',
      scrollTrigger: { trigger: el, start: 'top 80%', end: 'bottom 45%', scrub: true },
    });
  });

  $$('[data-count]').forEach((el) => {
    const to = +el.dataset.count;
    const o = { v: 0 };
    gsap.to(o, {
      v: to, duration: 2, ease: 'power3.out',
      onUpdate: () => { el.textContent = Math.round(o.v); },
      scrollTrigger: { trigger: el, start: 'top 85%', once: true },
    });
  });
}

/* ------------------------------------------------------------------ */
/* project openers: pinned clip-path expansion                         */
/* ------------------------------------------------------------------ */
const OPENER_FULL = 0.97;   // share of the pin where everything has arrived and the page still holds
const openers = new Map();  // project section -> its pin, for the menu links

function initOpeners() {
  $$('.p-open').forEach((open) => {
    const media = $('.p-open__media', open);
    const img = $('img', media);
    const chars = splitChars($('.p-title', open));
    const tl = gsap.timeline({
      scrollTrigger: { trigger: open, start: 'top top', end: '+=110%', scrub: 0.6, pin: true, anticipatePin: 1 },
    });
    tl.to(media, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'power2.inOut', duration: 1 }, 0)
      .to(img, { scale: 1, ease: 'power2.out', duration: 1.2 }, 0)
      .to($('.p-open__shade', open), { opacity: 1, duration: 0.6 }, 0.45)
      .from(chars, { yPercent: 115, stagger: 0.02, duration: 0.5, ease: 'power3.out' }, 0.5)
      .from($('.p-where', open), { opacity: 0, x: -20, duration: 0.3 }, 0.6)
      .from($('.p-kicker', open), { opacity: 0, y: 20, duration: 0.3 }, 0.75)
      .from($$('.p-meta > div', open), { opacity: 0, y: 24, stagger: 0.05, duration: 0.3 }, 0.8)
      .to({}, { duration: 0.2 });
    openers.set(open.closest('.project'), tl.scrollTrigger);
  });
}

/* ------------------------------------------------------------------ */
/* cube menu: the disassembled hero pieces are the works index         */
/* ------------------------------------------------------------------ */
function initCubeMenu() {
  // the index lives in the page as plain links (top piece first);
  // here each label is tied to a piece of the cube
  const root = $('.cube-menu');
  if (!hero) { root.remove(); return; }
  const els = $$('.cm-item', root);
  els.forEach((el) => el.insertAdjacentHTML('beforeend', `<span class="cm-thumb" style="background-image:url(${thumb(el.dataset.preview)})"></span>`));
  $('.cube-menu__head', root).insertAdjacentHTML('afterend', `<svg class="cube-menu__leads" aria-hidden="true">${els.map((el) => `<polyline/><circle r="2.5"${el.dataset.cat ? ` data-cat="${el.dataset.cat}"` : ''}/>`).join('')}</svg>`);
  const lines = $$('polyline', root);
  const dots = $$('circle', root);
  // pointing at a label lifts its piece out of the stack
  els.forEach((el, i) => {
    const on = () => hero.focusMenu(i);
    const off = () => hero.focusMenu(-1);
    el.addEventListener('pointerenter', on);
    el.addEventListener('pointerleave', off);
    el.addEventListener('focus', on);
    el.addEventListener('blur', off);
    // the label's click also stands in for a click on its piece
    el.addEventListener('click', () => sound.cue('open'));
  });

  const fitNote = initCubeNote(root);
  let last = -2, warmed = false;
  hero.setMenu({
    // each piece takes the color of its project's category (About me has none and stays concrete)
    colors: els.map((el) => getComputedStyle(el).getPropertyValue('--cat').trim()),
    // a clicked piece follows its label's link (smooth-scrolled by the anchor handler)
    onSelect: (i) => { if (els[i]) els[i].click(); },
    onFrame: (anchors, on, hov) => {
      root.style.opacity = on.toFixed(3);
      root.style.visibility = on > 0.01 ? 'visible' : 'hidden';
      root.classList.toggle('is-live', on > 0.5);
      document.body.classList.toggle('cube-menu-open', on > 0.3);
      if (on <= 0.01) return;
      if (!warmed && !light) { warmed = true; els.forEach((el) => { new Image().src = el.dataset.preview; }); }
      if (hov !== last) {
        last = hov;
        if (hov >= 0) sound.cue('point');
        [els, lines, dots].forEach((set) => set.forEach((el, i) => el.classList.toggle('is-on', i === hov)));
        root.classList.toggle('has-hover', hov >= 0);
      }
      const W = window.innerWidth, H = window.innerHeight;
      const narrow = W < 760;
      root.classList.toggle('is-narrow', narrow);
      if (narrow) {
        fitNote(0);
        // phones: a compact tag sits on each piece, nudged down where tags would collide
        const box = anchors.map((a, i) => {
          const w = els[i].offsetWidth, h = els[i].offsetHeight;
          return { i, w, h, x: Math.max(8, Math.min(W - 8 - w, a.x - w / 2)), y: a.y - h / 2 };
        }).sort((p, q) => p.y - q.y);
        box.forEach((b, k) => {
          for (let pass = 0; pass < 2; pass++) {
            for (let j = 0; j < k; j++) {
              const o = box[j];
              if (b.x < o.x + o.w + 6 && o.x < b.x + b.w + 6 && b.y < o.y + o.h + 4) b.y = o.y + o.h + 4;
            }
          }
          els[b.i].style.transform = `translate(${b.x}px, ${b.y}px)`;
        });
        return;
      }
      // desktop: callouts in two columns either side of the stack, leaders back to each piece
      const xs = anchors.map((a) => a.x).sort((p, q) => p - q);
      const n = xs.length;
      const mid = (xs[(n - 1) >> 1] + xs[n >> 1]) / 2;
      const reach = Math.min(W, H) * 0.09 + 30;
      const col = { [-1]: xs[0] - reach, 1: xs[n - 1] + reach };
      const side = anchors.map((a) => (a.x < mid ? -1 : 1));
      // pull a column in when its widest label would run off the screen edge
      const widest = (s) => Math.max(0, ...els.filter((_, i) => side[i] === s).map((el) => el.offsetWidth));
      col[1] = Math.min(col[1], W - 24 - widest(1));
      col[-1] = Math.max(col[-1], 24 + widest(-1));
      fitNote(col[-1] - widest(-1));
      const ly = anchors.map((a) => a.y);
      [-1, 1].forEach((s) => {
        const idx = anchors.map((_, i) => i).filter((i) => side[i] === s).sort((p, q) => ly[p] - ly[q]);
        for (let k = 1; k < idx.length; k++) ly[idx[k]] = Math.max(ly[idx[k]], ly[idx[k - 1]] + 54);
      });
      anchors.forEach((a, i) => {
        const s = side[i], cx = col[s];
        els[i].classList.toggle('is-left', s < 0);
        els[i].classList.toggle('is-low', ly[i] > H * 0.55);
        els[i].style.transform = `translate(${cx}px, ${ly[i]}px) translate(${s < 0 ? -100 : 0}%, -50%)`;
        lines[i].setAttribute('points', `${a.px},${a.py} ${cx - s * 30},${ly[i]} ${cx - s * 8},${ly[i]}`);
        dots[i].setAttribute('cx', a.px);
        dots[i].setAttribute('cy', a.py);
      });
    },
  });
}

// the note about the cube itself stands left of the labels; without room there it folds into a button
function initCubeNote(root) {
  const note = $('.cube-note', root), btn = $('.cube-note__open', note), card = $('.cube-note__card', note);
  const NAME_RISE = 128;   // how far the slanted name climbs under the note
  let folded = null, height = 0;
  const open = (on) => { note.classList.toggle('is-open', on); btn.setAttribute('aria-expanded', on); };
  btn.addEventListener('click', () => open(!note.classList.contains('is-open')));
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.cube-note, .lb')) open(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !folded || !note.classList.contains('is-open') || document.body.classList.contains('lb-open')) return;
    if (note.contains(document.activeElement)) btn.focus();
    open(false);
  });
  // edge: where the left labels begin. The pieces sway, so it takes a little more room to unfold than to stay open
  return (edge) => {
    if (!folded) height = card.offsetHeight || height;
    const H = window.innerHeight;
    const nameTop = H - Math.max(170, Math.min(240, H * 0.24)) - NAME_RISE;
    const wide = edge - note.offsetLeft - 292 > (folded ? 24 : 12);
    const fold = !wide || note.offsetTop + height > nameTop;
    if (fold === folded) return;
    folded = fold;
    note.classList.toggle('is-folded', fold);
    open(false);
  };
}

/* ------------------------------------------------------------------ */
/* magnifier lens on drawings                                          */
/* ------------------------------------------------------------------ */
// the moving routes of the plan in a figure, for its magnifier and the full-screen viewer
const planRoutes = new Map();
function initLens() {
  if (!finePointer) return;
  $$('.lens').forEach((fig) => {
    const zoom = parseFloat(fig.dataset.zoom || 2.4);
    const glass = document.createElement('div');
    glass.className = 'lens__glass';
    fig.appendChild(glass);
    const R = 110;
    let src = '';
    // over a playing animation the glass shows the moving picture, redrawn every frame
    const video = $('video[data-loop]', fig);
    let at = null, raf = 0;
    if (video) {
      const cv = document.createElement('canvas');
      const px = cv.width = cv.height = Math.round(R * 2 * Math.min(2, window.devicePixelRatio || 1));
      const g = cv.getContext('2d');
      glass.appendChild(cv);
      const draw = () => {
        raf = 0;
        if (!at || !fig.classList.contains('is-on')) return;
        g.clearRect(0, 0, px, px);
        if (fig.classList.contains('is-playing')) {
          const kx = video.videoWidth / at.w, ky = video.videoHeight / at.h, r = R / zoom;
          g.drawImage(video, (at.x - r) * kx, (at.y - r) * ky, 2 * r * kx, 2 * r * ky, 0, 0, px, px);
        }
        raf = requestAnimationFrame(draw);
      };
      fig.addEventListener('pointermove', () => { if (!raf) raf = requestAnimationFrame(draw); });
    }
    fig.addEventListener('pointermove', (e) => {
      // the newest picture (the programme viewer stacks a fresh one on each switch)
      const imgs = $$('img', fig);
      const img = imgs[imgs.length - 1];
      if (!img || !img.naturalWidth) return;
      const s = img.currentSrc || img.src;
      if (s !== src) { src = s; glass.style.backgroundImage = `url(${s})`; }
      // renders sit cropped (object-fit: cover) in a masked frame: map the pointer onto the
      // picture as drawn, and only magnify inside the part that is actually visible
      const ir = img.getBoundingClientRect();
      const css = getComputedStyle(img), mask = img.closest('.img-mask, .program__view');
      // a cropped picture (css/style.css, CROPS) is larger than its frame: ox, oy say which part of it shows
      const crop = img.hasAttribute('data-crop'), pc = (v) => parseFloat(v) / 100;
      const pos = (crop ? css.objectPosition : '50% 50%').split(' ').map(pc);
      let vr = (mask || img).getBoundingClientRect();
      if (crop && !mask) {
        const cut = 1 - 1 / (parseFloat(css.scale) || 1), l = ir.left + ir.width * cut * pc(css.getPropertyValue('--ox')), t = ir.top + ir.height * cut * pc(css.getPropertyValue('--oy'));
        vr = { left: l, top: t, right: l + ir.width * (1 - cut), bottom: t + ir.height * (1 - cut) };
      }
      const fr = fig.getBoundingClientRect();
      const inside = e.clientX >= vr.left && e.clientX <= vr.right && e.clientY >= vr.top && e.clientY <= vr.bottom;
      const on = inside && !e.target.closest('.axo__open');
      fig.classList.toggle('is-on', on);
      if (!on) return;
      const k = css.objectFit === 'cover' ? Math.max(ir.width / img.naturalWidth, ir.height / img.naturalHeight) : 0;
      const cw = k ? img.naturalWidth * k : ir.width, ch = k ? img.naturalHeight * k : ir.height;
      const x = e.clientX - ir.left - (ir.width - cw) * pos[0], y = e.clientY - ir.top - (ir.height - ch) * pos[1];
      at = { x, y, w: cw, h: ch };
      glass.style.left = `${e.clientX - fr.left - R}px`;
      glass.style.top = `${e.clientY - fr.top - R}px`;
      glass.style.backgroundSize = `${cw * zoom}px ${ch * zoom}px`;
      glass.style.backgroundPosition = `${-(x * zoom - R)}px ${-(y * zoom - R)}px`;
      const over = $('.routes', glass);
      if (over) Object.assign(over.style, { left: `${-(x * zoom - R)}px`, top: `${-(y * zoom - R)}px`, width: `${cw * zoom}px`, height: `${ch * zoom}px` });
    });
    fig.addEventListener('pointerleave', () => fig.classList.remove('is-on'));
  });
}

/* ------------------------------------------------------------------ */
/* looping animations: loaded when near, playing only while in view    */
/* ------------------------------------------------------------------ */
// Phones show the part of the entrances animation around the building, cut from the full-size film so it stays sharp:
// the film, its first frame, and where the cut lies in the whole picture (the same numbers are in css/style.css, .axo)
const NEAR = { film: 'assets/video/ds5-axo-near.mp4', still: 'assets/small/ds5-axo-near.webp', x: 330 / 2560, y: 522 / 1624, w: 960 / 2560, h: 960 / 1624 };
const loops = new WeakMap();   // video -> what the image viewer needs to open it while it plays
function initLoops() {
  const phone = window.matchMedia('(max-width: 820px)');
  $$('video[data-loop]').forEach((video) => {
    const fig = video.closest('figure');
    // which film is on the page: the whole campus, or on phones the cut around the building
    const show = (cut) => { fig.classList.toggle('is-cut', cut); if (cut) video.poster = NEAR.still; else video.removeAttribute('poster'); };
    if (reduced) { show(phone.matches); return; }   // the still stays
    let near = false, seen = false, held = false;
    const play = () => { if ((seen || held) && video.src) video.play().catch(() => {}); };
    // fetched whole, so it loops cleanly on servers without range requests (serve.ps1)
    const files = {};
    const file = (src) => files[src] = files[src] || fetch(src)
      .then((r) => { if (!r.ok) throw new Error(`animation ${r.status}`); return r.blob(); })
      .then((b) => URL.createObjectURL(new Blob([b], { type: 'video/mp4' })))
      .catch((err) => { delete files[src]; throw err; });
    const load = () => {
      if (near) return;
      near = true;
      const cut = phone.matches;
      show(cut);
      (cut ? file(NEAR.film).catch(() => file(video.dataset.loopSmall).then((url) => { show(false); return url; })) : file(video.dataset.loop))
        .then((url) => { if (cut !== phone.matches) { near = false; load(); return; } video.src = url; play(); })
        .catch((err) => { near = false; console.warn('animation unavailable', err); });
    };
    phone.addEventListener('change', () => { if (video.src) { near = false; load(); } });   // a phone turned on its side
    loops.set(video, {
      full: () => file(video.dataset.loop),
      // keeps it running while it is open in the viewer, wherever the page is scrolled to
      hold: (on) => { held = on; if (on) { load(); play(); } else if (!seen) video.pause(); },
    });
    video.muted = true;
    video.addEventListener('playing', () => fig.classList.add('is-playing'));
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting) load();
    }, { rootMargin: '150% 0px' }).observe(fig);
    new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      if (seen) play(); else if (!held) video.pause();
    }).observe(fig);
  });
}

/* ------------------------------------------------------------------ */
/* drag rails (pavilion drawings, development sketches)                */
/* ------------------------------------------------------------------ */
function initRails() {
  $$('.rail').forEach((rail) => {
    // mouse drags with inertia; touch keeps native swiping. The pointer is only captured once it
    // has really moved, so a plain click still reaches the image (and opens it).
    let down = false, dragging = false, sx = 0, sl = 0, v = 0, lx = 0, raf, pid = 0;
    rail.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      down = true; dragging = false; sx = lx = e.clientX; sl = rail.scrollLeft; v = 0; pid = e.pointerId;
      cancelAnimationFrame(raf);
    });
    rail.addEventListener('pointermove', (e) => {
      if (!down) return;
      if (!dragging && Math.abs(e.clientX - sx) > 6) { dragging = true; rail.setPointerCapture(pid); rail.classList.add('is-dragging'); }
      if (!dragging) return;
      rail.scrollLeft = sl - (e.clientX - sx);
      v = e.clientX - lx; lx = e.clientX;
    });
    const end = () => {
      if (!down) return;
      down = false;
      if (!dragging) return;
      const glide = () => {
        rail.scrollLeft -= v; v *= 0.94;
        if (Math.abs(v) > 0.4) raf = requestAnimationFrame(glide);
        else rail.classList.remove('is-dragging');
      };
      glide();
    };
    rail.addEventListener('pointerup', end);
    rail.addEventListener('pointercancel', end);
    rail.addEventListener('dragstart', (e) => e.preventDefault());

    // arrow buttons step by roughly one card
    const wrap = rail.closest('.rail-wrap');
    $$('.rail-btn', wrap || document.createElement('div')).forEach((b) => b.addEventListener('click', () => {
      const item = $('.rail__item', rail);
      const step = item ? item.getBoundingClientRect().width + 22 : rail.clientWidth * 0.6;
      rail.scrollBy({ left: step * +b.dataset.dir, behavior: 'smooth' });
    }));

    gsap.from($$('.rail__item', rail), { x: 160, opacity: 0, stagger: 0.08, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: rail, start: 'top 85%', once: true } });
  });
}

// stacked image sequences swap instantly, so fetch their hidden frames before they arrive
function warm(imgs, trigger) {
  ScrollTrigger.create({ trigger, start: 'top 250%', once: true, onEnter: () => imgs.forEach((i) => { i.loading = 'eager'; }) });
}

/* ------------------------------------------------------------------ */
/* terrain stepper (Cameroon)                                          */
/* ------------------------------------------------------------------ */
function initStepper() {
  $$('[data-stepper]').forEach((sec) => {
    const imgs = $$('.stepper__stage img', sec);
    const items = $$('.stepper__list li', sec);
    const idxEl = $('.stepper__idx', sec);
    warm(imgs, sec);
    let cur = -1;
    const set = (i) => {
      if (i === cur) return;
      cur = i;
      imgs.forEach((im, k) => im.classList.toggle('is-active', k === i));
      items.forEach((li, k) => li.classList.toggle('is-active', k === i));
      idxEl.textContent = String(i + 1).padStart(2, '0');
    };
    set(0);
    const mm = gsap.matchMedia();
    mm.add('(min-width: 821px)', () => {
      ScrollTrigger.create({
        trigger: sec, pin: $('.stepper__pin', sec), start: 'top top', end: `+=${imgs.length * 60}%`, scrub: true,
        onUpdate: (s) => set(Math.min(imgs.length - 1, Math.floor(s.progress * imgs.length))),
      });
    });
    mm.add('(max-width: 820px)', () => {
      // The drawing stays put while the page scrolls through one stop per step.
      const pin = $('.stepper__pin', sec);
      const stops = imgs.map((_, k) => {
        const stop = document.createElement('i');
        stop.className = 'stepper__stop';
        stop.style.setProperty('--k', k);
        sec.appendChild(stop);
        return stop;
      });
      const measure = () => sec.style.setProperty('--pin-h', `${pin.offsetHeight}px`);
      measure();
      const ro = new ResizeObserver(measure);
      ro.observe(pin);
      const st = ScrollTrigger.create({
        trigger: stops[0], start: 'top top', endTrigger: stops[stops.length - 1], end: 'top top',
        onUpdate: (s) => set(Math.round(s.progress * (imgs.length - 1))),
        onRefresh: (s) => set(Math.round(s.progress * (imgs.length - 1))),
      });
      // A hard flick would still rush past the lot, so on the way down the page is held for a moment
      // at every step not yet seen. Menu links glide by untouched, and once seen the steps scroll freely.
      const root = document.documentElement;
      const seen = imgs.map(() => false);
      let last = window.scrollY, byHand = false, heldAt = null, timer;
      const release = () => { heldAt = null; root.classList.remove('is-held'); };
      const onTouch = () => { byHand = true; };
      const onScroll = () => {
        if (heldAt !== null) { if (Math.abs(window.scrollY - heldAt) > 1) window.scrollTo(0, heldAt); return; }
        const y = window.scrollY, from = last;
        last = y;
        if (lenis.isScrolling === 'smooth') byHand = false;
        if (!byHand || y <= from) return;
        const tops = stops.map((s) => Math.round(s.getBoundingClientRect().top + y));
        const k = tops.findIndex((t, i) => !seen[i] && from < t && y >= t);
        if (k < 0) return;
        seen[k] = true;
        heldAt = last = tops[k];
        root.classList.add('is-held');
        window.scrollTo(0, heldAt);
        set(k);
        timer = setTimeout(release, 600);
      };
      window.addEventListener('touchmove', onTouch, { passive: true });
      window.addEventListener('scroll', onScroll, { passive: true });
      const picks = items.map((li, k) => {
        const pick = () => lenis.scrollTo(stops[k], { duration: 0.8 });
        li.addEventListener('click', pick);
        return () => li.removeEventListener('click', pick);
      });
      return () => {
        window.removeEventListener('touchmove', onTouch);
        window.removeEventListener('scroll', onScroll);
        clearTimeout(timer); release(); ro.disconnect(); st.kill();
        picks.forEach((un) => un());
        stops.forEach((s) => s.remove());
      };
    });
  });
}

/* ------------------------------------------------------------------ */
/* horizontal pinned process (Garden)                                  */
/* ------------------------------------------------------------------ */
// On phones the cards are a plain sideways swipe (css/style.css, "garden layers on phones"); wider screens
// keep the pinned track that moves with the page scroll.
function initHScroll() {
  $$('[data-hscroll]').forEach((sec) => {
    const track = $('.hscroll__track', sec);
    const dist = () => Math.max(0, track.scrollWidth - window.innerWidth);
    warm($$('img', track), sec);
    gsap.matchMedia().add({
      swipe: '(max-width: 820px), (pointer: coarse) and (max-height: 500px)',
      wide: '(min-width: 821px)',
    }, (ctx) => {
      if (ctx.conditions.swipe) return;
      track.scrollLeft = 0;
      const tween = gsap.to(track, {
        x: () => -dist(), ease: 'none',
        scrollTrigger: { trigger: sec, pin: $('.hscroll__pin', sec), start: 'top top', end: () => '+=' + dist() * 1.4, scrub: 0.8, invalidateOnRefresh: true },
      });
      $$('.hcard', sec).forEach((card) => {
        gsap.fromTo($('img', card), { xPercent: -8 }, {
          xPercent: 8, ease: 'none',
          scrollTrigger: { trigger: card, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true },
        });
        gsap.from($('figcaption', card), {
          opacity: 0, y: 30, duration: 1, ease: 'expo.out',
          scrollTrigger: { trigger: card, containerAnimation: tween, start: 'left 85%', once: true },
        });
      });
    });
  });
}

/* ------------------------------------------------------------------ */
/* circular life cycle (Design Studio IV)                              */
/* ------------------------------------------------------------------ */
// The Rhino progress models run on one timeline u ∈ [0, 4]; page scroll and the bar both drive it.
function initCycle() {
  const sec = $('[data-cycle]');
  if (!sec) return;
  const view = $('.lc-view', sec);
  const canvas = $('.lc-canvas', sec);
  const titleNum = $('.lc-title__num', sec);
  const titleName = $('.lc-title__name', sec);
  const bar = $('.lc-bar', sec);
  const rail = $('.lc-bar__rail', sec);
  const fill = $('.lc-bar__fill', sec);
  const decay = $('.lc-bar__decay span', sec);
  const handle = $('.lc-bar__handle', sec);
  const read = $('.lc-bar__read', sec);
  const stops = $$('.lc-bar__stops button', sec);
  const labelsEl = $('.lc-labels', sec);
  const NAMES = ['Preexistence', 'Demolition', 'Rehabilitation', 'New structure', 'Decay'].map(tr);

  let lc = null, u = 0, stage = -1, labelEls = [], touch = null;
  const setU = (v) => {
    u = Math.max(0, Math.min(4, v));
    if (lc) lc.setTime(u);
    const pct = (u / 4) * 100;
    fill.style.height = pct + '%';
    handle.style.top = pct + '%';
    const dil = Math.max(0, Math.min(1, u - 3));
    decay.style.height = dil * 100 + '%';
    const s = Math.min(4, Math.round(u));
    // the decay opens with an ordinary flood, which the building stands through; then comes the once-in-100-years one, and only
    // at its crest does the structure give way (flood.js FLOOD)
    if (u > 3.02 && u < 3.2) read.textContent = tr('FLOODING');
    else if (u >= 3.2 && u < 3.56) read.textContent = tr('ONCE-IN-100-YEARS FLOOD');
    else if (u >= 3.56 && u < 3.98) read.textContent = `${tr('DILAPIDATION')} ${Math.round(Math.min(1, (u - 3.56) / 0.42) * 100)}%`;
    else read.textContent = NAMES[s].toUpperCase();
    // the readout shows beside the handle during the flood and the dilapidation, clear of the names above and below
    const event = u > 3.02 && u < 3.98;
    read.classList.toggle('is-on', event);
    if (event) {
      const leg = rail.offsetHeight / 4, room = Math.min(leg / 2, 24), y = (u - 3) * leg;
      read.style.transform = `translateY(${Math.max(room, Math.min(leg - room, y)) - y}px)`;
    }
    bar.setAttribute('aria-valuenow', Math.round(pct));
    bar.setAttribute('aria-valuetext', read.textContent.toLowerCase());
    // phones have no room beside the bar, so there the title says it
    const title = event && slimCycle.matches ? read.textContent : NAMES[s];
    if (titleName.textContent !== title) {
      titleName.textContent = title;
      titleNum.textContent = title === NAMES[s] ? String(s + 1).padStart(2, '0') : '05';
    }
    if (s !== stage) {
      stage = s;
      stops.forEach((b, k) => b.classList.toggle('is-active', k === s));
    }
  };
  stops.forEach((b, k) => {
    const tick = document.createElement('i');
    tick.className = 'lc-bar__tick';
    b.parentElement.style.top = tick.style.top = k * 25 + '%';
    rail.insertBefore(tick, handle);
  });
  setU(0);

  // scroll length per transition: the new structure takes longer, so its small parts can be seen falling into place,
  // and so does the decay, which holds two floods before the collapse
  const LEG = [1, 1, 1.9, 2.5];
  const LEG_SUM = LEG.reduce((a, b) => a + b, 0);
  const uOf = (p) => {
    let acc = 0;
    for (let k = 0; k < 4; k++) {
      const w = LEG[k] / LEG_SUM;
      if (p <= acc + w || k === 3) return k + Math.min(1, Math.max(0, (p - acc) / w));
      acc += w;
    }
    return 4;
  };
  const pOf = (v) => {
    const k = Math.min(3, Math.floor(v));
    return (LEG.slice(0, k).reduce((a, b) => a + b, 0) + LEG[k] * (v - k)) / LEG_SUM;
  };
  // the page holds while the five stages play out
  const st = ScrollTrigger.create({
    trigger: sec, pin: $('.cycle__pin', sec), start: 'top top', end: '+=' + Math.round(112 * LEG_SUM) + '%', scrub: true,
    onUpdate: (s) => setU(uOf(s.progress)),
  });
  // render only while any of it is on screen
  ScrollTrigger.create({
    trigger: sec, start: 'top bottom', end: 'bottom top',
    onToggle: (s) => { if (lc) lc.setActive(s.isActive); if (touch && !s.isActive) touch.leave(); },
  });
  // load the 6 MB of geometry only when the section approaches
  ScrollTrigger.create({
    trigger: sec, start: 'top 300%', once: true,
    onEnter: () => {
      try { lc = createLifecycle(canvas, { mobile: !isDesktop(), sound }); window.lifecycle = lc; }
      catch (err) { console.warn('life cycle viewer unavailable', err); return; }
      lc.ready.then(({ anchors }) => {
        view.classList.add('is-ready');
        touch = touchView(view, lc);
        labelEls = anchors.map((a) => {
          const el = document.createElement('div');
          el.className = 'lc-label';
          el.innerHTML = `<span>${tr(a.text)}</span>`;
          labelsEl.appendChild(el);
          return el;
        });
        const MIN_GAP = isDesktop() ? 150 : 118;
        lc.onFrame((t, list) => {
          const on = [];
          list.forEach((a, i) => {
            // zoomed in, a label goes when its place does, instead of waiting at the edge
            const near = !lc.view.own || (a.x > 0 && a.y > 0 && a.x < labelsEl.clientWidth && a.y < labelsEl.clientHeight);
            const vis = near && !a.behind && Math.abs(t - a.stage) < 0.3;
            labelEls[i].classList.toggle('is-on', vis);
            if (vis) on.push({ i, x: a.x, y: a.y });
            else labelEls[i].style.transform = `translate(${a.x}px, ${a.y}px)`;
          });
          // nudge labels of the same stage apart so circles and text never overlap
          for (let it = 0; it < 8; it++) {
            for (let p = 0; p < on.length; p++) for (let q = p + 1; q < on.length; q++) {
              const A = on[p], B = on[q];
              let dx = B.x - A.x, dy = B.y - A.y;
              const dist = Math.hypot(dx, dy);
              if (dist >= MIN_GAP) continue;
              if (dist < 0.01) { dx = 0; dy = 1; } else { dx /= dist; dy /= dist; }
              const push = (MIN_GAP - dist) / 2;
              A.x -= dx * push; A.y -= dy * push;
              B.x += dx * push; B.y += dy * push;
            }
          }
          // keep circle and text inside the view
          const W = labelsEl.clientWidth, H = labelsEl.clientHeight, mx = isDesktop() ? 90 : 84, left = slimCycle.matches ? mx + 30 : mx;
          on.forEach((o) => {
            o.x = Math.max(left, Math.min(W - mx, o.x));
            o.y = Math.max(40, Math.min(H - 60, o.y));
            labelEls[o.i].style.transform = `translate(${o.x}px, ${o.y}px)`;
          });
        });
        lc.setTime(u);
        const r = sec.getBoundingClientRect();
        lc.setActive(r.top < window.innerHeight && r.bottom > 0);
      }).catch((err) => console.warn('life cycle models failed to load', err));
    },
  });

  // dragging the bar scrubs the timeline (and the page with it)
  const scrollToU = (v, smooth) => {
    const y = st.start + pOf(Math.max(0, Math.min(4, v))) * (st.end - st.start);
    lenis.scrollTo(y, smooth ? { duration: 1.2 } : { immediate: true, force: true });
  };
  const fromPointer = (e) => {
    const r = rail.getBoundingClientRect();
    return ((e.clientY - r.top) / r.height) * 4;
  };
  let dragging = false;
  bar.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    dragging = true;
    bar.setPointerCapture(e.pointerId);
    scrollToU(fromPointer(e), false);
  });
  bar.addEventListener('pointermove', (e) => { if (dragging) scrollToU(fromPointer(e), false); });
  const stop = () => { dragging = false; };
  bar.addEventListener('pointerup', stop);
  bar.addEventListener('pointercancel', stop);
  bar.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 0.25, ArrowDown: 0.25, ArrowLeft: -0.25, ArrowUp: -0.25 }[e.key];
    if (step) { e.preventDefault(); scrollToU(u + step, true); }
    if (e.key === 'Home') { e.preventDefault(); scrollToU(0, true); }
    if (e.key === 'End') { e.preventDefault(); scrollToU(4, true); }
  });
  stops.forEach((b) => b.addEventListener('click', () => scrollToU(+b.dataset.stage, true)));
}

/* ------------------------------------------------------------------ */
/* development cycle (Design Studio V)                                 */
/* ------------------------------------------------------------------ */
// Ten Rhino development models on one timeline u ∈ [0, 9]; six of them are the named steps, the four between
// the second and third are the studies that led from the opened site to the first entrances.
function initDevCycle() {
  const sec = $('[data-devcycle]');
  if (!sec) return;
  const view = $('.lc-view', sec), canvas = $('.lc-canvas', sec), poster = $('.dc-poster', sec), note = $('.dc-note', sec);
  const titleNum = $('.lc-title__num', sec), titleName = $('.lc-title__name', sec);
  const bar = $('.lc-bar', sec), rail = $('.lc-bar__rail', sec), fill = $('.lc-bar__fill', sec), handle = $('.lc-bar__handle', sec), read = $('.lc-bar__read', sec);
  const stops = $$('.lc-bar__stops button', sec);
  // [model, number, name, note, still]: the six steps, with the four studies that led to the third and, between
  // two of those, a photograph that the model waits for
  const STEPS = [
    [0, '01', 'Pre-existence', 'Concrete fences and a single-purpose football pitch cut Building O off from the upper campus.', 1],
    [1, '02', 'Barrier breaking', 'The fences go first: the corner of the campus opens up to the city.', 2],
    [2, '2.1', 'Pre-roof additions', '', 3],
    [3, '2.2', 'Subdivision', '', 3],
    [3, '', 'Bracket fungi', 'The reference for the shapes that follow.', 3],
    [4, '2.3', 'Shape manipulation', '', 3],
    [5, '2.4', 'Grasshopper roofs', '', 3],
    [6, '03', 'Entrance directions', 'Parasitic tissue grows where people arrive, sized by an agent-based commuter simulation.', 3],
    [7, '04', 'New pedestrian paths', 'A larger pedestrian system guides users from every direction to the entrances.', 4],
    [8, '05', 'Parasite logic', 'Scaffolding and ETFE panels form a tumour-like structure that intersects the original volume.', 5],
    [9, '06', 'Sports field grid', 'A court for basketball, football and volleyball, shaped by the vectors of the new entrances.', 6],
  ].map(([model, no, name, about, img]) => [model, no, tr(name), about && tr(about), img]);
  // share of the scroll each transition gets; the parasite takes its time
  const LEG = [1.4, 0.55, 1.3, 0.9, 1.4, 0.95, 1.1, 1, 1.9, 1.1];
  const PHOTO = STEPS.findIndex(([, num]) => !num), photo = $('.dc-photo', sec);
  const SUM = LEG.reduce((a, b) => a + b, 0);
  // place on the timeline, counted in steps
  const vOf = (p) => {
    let acc = 0;
    for (let k = 0; k < LEG.length; k++) {
      const w = LEG[k] / SUM;
      if (p <= acc + w || k === LEG.length - 1) return k + Math.min(1, Math.max(0, (p - acc) / w));
      acc += w;
    }
    return LEG.length;
  };
  // the model for that place; after the photograph it moves on only once the picture is fading
  const uOf = (v) => {
    const k = Math.min(LEG.length - 1, Math.floor(v));
    let t = v - k;
    if (k === PHOTO) t = Math.max(0, (t - 0.3) / 0.7);
    return STEPS[k][0] + (STEPS[k + 1][0] - STEPS[k][0]) * t;
  };
  const pOf = (v) => {
    const k = Math.min(LEG.length - 1, Math.floor(v));
    return (LEG.slice(0, k).reduce((a, b) => a + b, 0) + LEG[k] * (v - k)) / SUM;
  };
  stops.forEach((b, k) => {
    const li = b.parentElement, tick = document.createElement('i');
    tick.className = 'lc-bar__tick';
    li.style.top = tick.style.top = pOf(k) * 100 + '%';
    rail.insertBefore(tick, handle);
  });

  let dc = null, p = 0, step = -1, touch = null;
  const setP = (to) => {
    p = Math.max(0, Math.min(1, to));
    const v = vOf(p), pct = p * 100;
    if (dc) dc.setTime(uOf(v));
    const shown = Math.max(0, Math.min(1, (v - PHOTO + 0.6) / 0.35, (PHOTO + 0.5 - v) / 0.35));
    photo.style.opacity = shown;
    canvas.style.opacity = 1 - 0.75 * shown;
    fill.style.height = pct + '%';
    handle.style.top = pct + '%';
    // a step owns the approach to its model: its name shows from halfway into the transition
    let s = 0;
    STEPS.forEach((_, k) => { if (v >= k - 0.5) s = k; });
    read.textContent = STEPS[s][2].toUpperCase();
    bar.setAttribute('aria-valuenow', Math.round(pct));
    bar.setAttribute('aria-valuetext', read.textContent.toLowerCase());
    if (s !== step) {
      step = s;
      titleNum.textContent = STEPS[s][1];
      titleName.textContent = STEPS[s][2];
      note.textContent = STEPS[s][3];
      stops.forEach((b, k) => b.classList.toggle('is-active', k === s));
      if (view.classList.contains('is-still')) poster.src = `assets/img/ds5-step-${STEPS[s][4]}.webp`;
    }
  };
  setP(0);
  // without WebGL (or the model) the renders of the six steps stand in
  const still = (err) => { console.warn('development cycle: showing the renders instead', err); view.classList.add('is-still'); poster.src = `assets/img/ds5-step-${STEPS[step][4]}.webp`; };

  const st = ScrollTrigger.create({
    trigger: sec, pin: $('.cycle__pin', sec), start: 'top top', end: '+=' + Math.round(85 * SUM) + '%', scrub: true,
    onUpdate: (s) => setP(s.progress),
  });
  ScrollTrigger.create({ trigger: sec, start: 'top bottom', end: 'bottom top', onToggle: (s) => { if (dc) dc.setActive(s.isActive); if (touch && !s.isActive) touch.leave(); } });
  ScrollTrigger.create({
    trigger: sec, start: 'top 300%', once: true,
    onEnter: () => {
      try { dc = createDevCycle(canvas, { mobile: !isDesktop(), sound }); } catch (err) { still(err); return; }
      dc.ready.then(() => {
        view.classList.add('is-ready');
        touch = touchView(view, dc);
        dc.setTime(uOf(vOf(p)));
        const r = sec.getBoundingClientRect();
        dc.setActive(r.top < window.innerHeight && r.bottom > 0);
      }).catch(still);
    },
  });

  const toP = (v, smooth) => lenis.scrollTo(st.start + Math.max(0, Math.min(1, v)) * (st.end - st.start), smooth ? { duration: 1.6 } : { immediate: true, force: true });
  const fromPointer = (e) => { const r = rail.getBoundingClientRect(); return (e.clientY - r.top) / r.height; };
  let dragging = false;
  bar.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    dragging = true; bar.setPointerCapture(e.pointerId); toP(fromPointer(e), false);
  });
  bar.addEventListener('pointermove', (e) => { if (dragging) toP(fromPointer(e), false); });
  const stop = () => { dragging = false; };
  bar.addEventListener('pointerup', stop);
  bar.addEventListener('pointercancel', stop);
  bar.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (d) { e.preventDefault(); toP(pOf(Math.max(0, Math.min(STEPS.length - 1, step + d))), true); }
    if (e.key === 'Home') { e.preventDefault(); toP(0, true); }
    if (e.key === 'End') { e.preventDefault(); toP(1, true); }
  });
  stops.forEach((b, k) => b.addEventListener('click', () => toP(pOf(k), true)));
}

/* ------------------------------------------------------------------ */
/* commuter simulation (Design Studio V)                               */
/* ------------------------------------------------------------------ */
function initCommuters() {
  const sec = $('[data-commute]');
  if (!sec) return;
  const box = $('.commute__box', sec), view = $('.commute__view', sec), track = $('.commute__track', sec), hand = $('.commute__hand', sec), tip = $('.commute__tip', sec);
  const playBtn = $('.commute__play', sec), speedBtn = $('.commute__speed', sec), fullBtn = $('.commute__full', sec), time = $('.commute__clock', sec);
  const out = Object.fromEntries($$('[data-n]', sec).map((el) => [el.dataset.n, el]));
  const num = (n) => n.toLocaleString(locale);
  const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  let sim = null, full = false, near = false, series = null;

  const modes = MODES.map(([name, colour], g) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-pressed', 'true');
    b.innerHTML = `<i style="background:${colour}"></i>${tr(name)} <em>0</em>`;
    b.addEventListener('click', () => { if (sim) b.setAttribute('aria-pressed', sim.toggle(g)); });
    $('.commute__modes', sec).append(b);
    return $('em', b);
  });

  $('.commute__modes', sec).insertAdjacentHTML('beforeend', '<span class="commute__key"><i class="is-stop"></i>' + tr('Bus stop') + '</span><span class="commute__key"><i class="is-quarter"></i>Egyetemváros</span><span class="commute__key"><i class="is-campus"></i>' + tr('Campus') + '</span>');

  const onFrame = ({ t, count, home, uni, o, coming, came }) => {
    const c = clock(t);
    hand.style.left = (t / 864) + '%';
    count.forEach((n, g) => set(modes[g], num(n)));
    set(out.way, num(count.reduce((a, b) => a + b, 0))); set(out.uni, num(uni)); set(out.home, num(home)); set(out.o, num(o)); set(out.coming, num(coming)); set(out.came, num(came));
    if (time.textContent !== c) {
      time.textContent = c;
      track.setAttribute('aria-valuenow', Math.floor(t / 60));
      track.setAttribute('aria-valuetext', c);
    }
  };
  // the day as a graph behind the handle: everyone on the way, one layer for each way of travelling
  const graph = (s) => {
    series = s;
    const n = s[0].length, low = new Array(n).fill(0), total = low.map((_, k) => s.reduce((a, m) => a + m[k], 0)), max = Math.max(...total) * 1.04;
    $('svg', track).innerHTML = s.map((m, g) => {
      const under = low.map((v, k) => `${k} ${(100 - v / max * 100).toFixed(1)}`).reverse();
      m.forEach((v, k) => { low[k] += v; });
      return `<path fill="${MODES[g][1]}" d="M${low.map((v, k) => `${k} ${(100 - v / max * 100).toFixed(1)}`).join('L')}L${under.join('L')}Z"/>`;
    }).join('');
  };
  const play = (v) => {
    sim.play(v);
    playBtn.classList.toggle('is-paused', !v);
    playBtn.setAttribute('aria-label', tr(v ? 'Pause' : 'Play'));
  };
  const active = () => { if (sim) sim.setActive(near || full); };

  ScrollTrigger.create({ trigger: view, start: 'top bottom', end: 'bottom top', onToggle: (s) => { near = s.isActive; active(); } });
  ScrollTrigger.create({
    trigger: sec, start: 'top 250%', once: true,
    onEnter: () => {
      sim = createCommuters(view, { onFrame, still: reduced });
      playBtn.classList.toggle('is-paused', reduced);
      if (reduced) playBtn.setAttribute('aria-label', tr('Play'));
      sim.ready.then((s) => { graph(s); view.classList.add('is-ready'); active(); })
        .catch((err) => { console.warn('commuter simulation', err); sim = null; $('.lc-loading', view).textContent = tr('THE SIMULATION COULD NOT BE LOADED'); });
    },
  });

  playBtn.addEventListener('click', () => { if (sim) play(!sim.playing); });
  const SPEEDS = [[1, 240], [4, 960], [0.25, 60]];   // simulated seconds a second
  let speed = 0;
  speedBtn.addEventListener('click', () => {
    if (!sim) return;
    speed = (speed + 1) % SPEEDS.length;
    sim.setSpeed(SPEEDS[speed][1]);
    speedBtn.textContent = SPEEDS[speed][0] + '×';
    speedBtn.setAttribute('aria-label', `${tr('Speed:')} ${speedBtn.textContent}`);
  });
  const views = $$('[data-view]', sec);
  const mark = (name) => views.forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === name));
  views.forEach((b) => b.addEventListener('click', () => { if (sim) { sim.go(b.dataset.view); mark(b.dataset.view); } }));
  $$('[data-zoom]', sec).forEach((b) => b.addEventListener('click', () => { if (sim) { sim.zoom(+b.dataset.zoom); mark(''); } }));

  // time: drag, tap or arrow keys; the mouse alone reads the graph
  const timeAt = (e) => { const r = track.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 86400; };
  let scrub = false;
  track.addEventListener('pointerdown', (e) => { if (!sim) return; scrub = true; track.setPointerCapture(e.pointerId); tip.hidden = true; sim.setTime(timeAt(e)); });
  track.addEventListener('pointermove', (e) => {
    if (!sim) return;
    if (scrub) { sim.setTime(timeAt(e)); return; }
    if (e.pointerType !== 'mouse' || !series) return;
    const t = timeAt(e), k = Math.round(t / 300);
    tip.hidden = false;
    tip.textContent = `${clock(k * 300)} · ${num(series.reduce((a, m) => a + m[k], 0))} ${tr('on the way')}`;
    tip.style.left = Math.max(12, Math.min(88, t / 864)) + '%';
  });
  ['pointerup', 'pointercancel'].forEach((n) => track.addEventListener(n, () => { scrub = false; }));
  track.addEventListener('pointerleave', () => { tip.hidden = true; });
  track.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 300, ArrowUp: 300, ArrowLeft: -300, ArrowDown: -300, PageUp: 3600, PageDown: -3600 }[e.key];
    if (!sim || (!d && e.key !== 'Home' && e.key !== 'End')) return;
    e.preventDefault();
    sim.setTime(d ? sim.time + d : e.key === 'Home' ? 0 : 86400);
  });

  // dragging turns the city; with the right button, shift or two fingers it moves. On the page a finger turns it only
  // sideways, up and down scrolls past it
  const fingers = new Map();
  let move = false;
  view.addEventListener('contextmenu', (e) => e.preventDefault());
  view.addEventListener('pointerdown', (e) => {
    if (!sim || e.target.closest('button')) return;
    move = e.button === 2 || e.shiftKey;
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    view.setPointerCapture(e.pointerId);
  });
  view.addEventListener('pointermove', (e) => {
    const was = fingers.get(e.pointerId);
    if (!was || !sim) return;
    const other = [...fingers].find(([id]) => id !== e.pointerId);
    const dx = e.clientX - was[0], dy = e.clientY - was[1];
    if (!dx && !dy) return;
    if (other) sim.pan(dx / 2, dy / 2); else if (move) sim.pan(dx, dy); else sim.turn(dx, full || e.pointerType === 'mouse' ? dy : 0);
    if (other) {
      const [ox, oy] = other[1], r = view.getBoundingClientRect();
      const d0 = Math.hypot(was[0] - ox, was[1] - oy), d1 = Math.hypot(e.clientX - ox, e.clientY - oy);
      if (d0 > 10 && d1 > 10) sim.zoom(d1 / d0, (e.clientX + ox) / 2 - r.left, (e.clientY + oy) / 2 - r.top);
    }
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    mark('');
  });
  ['pointerup', 'pointercancel'].forEach((n) => view.addEventListener(n, (e) => fingers.delete(e.pointerId)));
  view.addEventListener('wheel', (e) => {
    if (!full || !sim) return;               // on the page the wheel scrolls
    e.preventDefault();
    const r = view.getBoundingClientRect();
    sim.zoom(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    mark('');
  }, { passive: false });

  // full screen: the whole box moves to the end of the page, over everything, and back to its place
  const hole = document.createElement('div');
  const open = (v) => {
    if (v === full) return;
    full = v;
    fingers.clear();
    if (v) { hole.style.height = box.offsetHeight + 'px'; box.replaceWith(hole); document.body.append(box); lenis.stop(); } else { hole.replaceWith(box); lenis.start(); }
    box.classList.toggle('is-full', v);
    if (v) { box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', tr('Commuter simulation')); } else ['role', 'aria-modal', 'aria-label'].forEach((a) => box.removeAttribute(a));
    fullBtn.textContent = tr(v ? 'CLOSE' : 'FULL SCREEN');
    fullBtn.focus({ preventScroll: true });
    active();
  };
  fullBtn.addEventListener('click', () => open(!full));
  window.addEventListener('keydown', (e) => {
    if (!full) return;
    if (e.key === 'Escape') { open(false); return; }
    if (e.key !== 'Tab') return;             // the focus stays inside
    const all = $$('button, [tabindex="0"]', box), i = all.indexOf(document.activeElement);
    if (e.shiftKey ? i <= 0 : i === all.length - 1) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
  });
}

/* ------------------------------------------------------------------ */
/* programme list (Design Studio IV)                                   */
/* ------------------------------------------------------------------ */
// puts a new picture over the one in a viewer: wiped in from below, or (still) faded in, so that drawings of the
// same building lie exactly on each other while they change
function swapPicture(view, src, alt, still, crop) {
  const img = document.createElement('img');
  img.src = small(src);
  if (light) img.dataset.full = src;
  img.alt = alt;
  if (crop) crop(img);
  Object.assign(img.style, { position: 'absolute', inset: '0' });
  view.appendChild(img);
  // only what lies under this picture goes: a newer one may already be on its way in
  const onComplete = () => { while (view.firstChild !== img && img.parentNode === view) view.removeChild(view.firstChild); };
  // the drawings have no background, so the one underneath fades away meanwhile
  if (still) img.decode().catch(() => {}).then(() => {
    gsap.to([...view.children].slice(0, [...view.children].indexOf(img)), { opacity: 0, duration: 0.45, ease: 'power1.out', overwrite: true });
    gsap.fromTo(img, { opacity: 0 }, { opacity: 1, duration: 0.45, ease: 'power1.out', onComplete });
  });
  else gsap.fromTo(img, { clipPath: 'inset(100% 0 0 0)', scale: 1.2 }, { clipPath: 'inset(0% 0 0 0)', scale: 1, duration: 1.1, ease: 'expo.out', onComplete });
  if (still) img.style.opacity = 0;
}

function initProgram() {
  $$('.program').forEach((sec) => {
    const view = $('.program__view', sec);
    const btns = $$('.prog', sec);
    const show = (b) => {
      if (b.classList.contains('is-active')) return;
      btns.forEach((x) => x.classList.toggle('is-active', x === b));
      swapPicture(view, b.dataset.img, b.querySelector('.prog__t').textContent, sec.hasAttribute('data-still'),
        b.hasAttribute('data-crop') && ((img) => { img.setAttribute('data-crop', ''); img.style.cssText = b.style.cssText; }));
    };
    btns.forEach((b) => {
      b.addEventListener('click', () => show(b));
      if (finePointer) b.addEventListener('pointerenter', () => show(b));
    });
  });
}

/* ------------------------------------------------------------------ */
/* the building that lifts apart (Helsinki ADM)                        */
/* ------------------------------------------------------------------ */
// --e on the model runs from 0, the floors stacked, to 1, lifted apart as on the competition board (css/style.css, .lift)
function initLift() {
  $$('[data-lift]').forEach((sec) => {
    const stage = $('.lift__stage', sec), view = $('.program__view', sec), fig = $('.lift__plan', sec), cap = $('figcaption', fig);
    const routes = createRoutes(reduced);
    const btns = $$('.lift__btn', sec), parts = $$('.lift__layer, .lift__glow, .lift__info', sec);
    const show = (b) => {
      if (!b || b.classList.contains('is-active')) return;
      btns.forEach((x) => { x.classList.toggle('is-active', x === b); x.setAttribute('aria-pressed', x === b); });
      parts.forEach((p) => p.classList.toggle('is-active', p.dataset.floor === b.dataset.floor));
      cap.textContent = `${$('.lift__name', b).textContent}, floor plan`;
      swapPicture(view, b.dataset.img, cap.textContent, true);
      routes.play(b.dataset.floor);
    };
    // the routes lie over the picture and move only while they can be seen, on the page or full screen
    routes.show(fig, cap, () => !document.body.classList.contains('lb-open'));
    const glass = $('.lens__glass', fig);
    if (glass) routes.show(glass, null, () => fig.classList.contains('is-on'));
    planRoutes.set(fig, routes);
    let begun = false;
    const step = (time, ms) => routes.step(ms / 1000);
    new IntersectionObserver((es) => {
      const e = es[es.length - 1];
      gsap.ticker.remove(step);
      if (e.isIntersecting) gsap.ticker.add(step);
      if (!begun && e.intersectionRatio >= 0.45) { begun = true; routes.play($('.lift__btn.is-active', sec).dataset.floor); }
    }, { threshold: [0, 0.45] }).observe(view);
    btns.forEach((b) => b.addEventListener('click', () => show(b)));
    // the floors themselves answer too: the nearest one to the pointer, by the height its button stands at
    const at = (e) => {
      const r = stage.getBoundingClientRect(), y = (e.clientY - r.top) / r.height * 100;
      return btns.reduce((a, b) => (Math.abs(parseFloat(b.style.top) - y) < Math.abs(parseFloat(a.style.top) - y) ? b : a));
    };
    stage.addEventListener('click', (e) => show(at(e)));
    // the floor a click would open glows brighter, from the model or from its name
    const hot = (b) => parts.forEach((p) => p.classList.toggle('is-hot', !!b && p.dataset.floor === b.dataset.floor));
    stage.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') hot(at(e)); });
    stage.addEventListener('pointerleave', () => hot());
    btns.forEach((b) => { b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hot(b); }); b.addEventListener('pointerleave', () => hot()); });
    if (!reduced) gsap.fromTo(stage, { '--e': 0 }, { '--e': 1, ease: 'power1.inOut', scrollTrigger: { trigger: stage, start: 'top 72%', end: 'top 12%', scrub: 0.6 } });
  });

  // section drawings are uncovered from the left as they scroll in, like the cut moving through the building
  if (!reduced) $$('[data-cut]').forEach((el) => {
    gsap.fromTo(el, { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none', scrollTrigger: { trigger: el, start: 'top 92%', end: 'top 45%', scrub: 0.6 } });
  });
}

/* ------------------------------------------------------------------ */
/* GRID 808 component library: the panel's own drawings, drawn in      */
/* ------------------------------------------------------------------ */
const UNIT_WIDEST = 520;   // widest drawing on the board, in its pixels: all icons share the panel's scale

// stagger each outline (--o, 0..1) in the direction the unit works in
function orderUnitPaths(svg, mode) {
  const paths = $$('path', svg);
  const c = paths.map((p) => { const b = p.getBBox(); return [b.x + b.width / 2, b.y + b.height / 2]; });
  const mx = c.reduce((s, p) => s + p[0], 0) / c.length;
  const my = c.reduce((s, p) => s + p[1], 0) / c.length;
  let key = (p) => -p[1];                                     // up: from the base
  if (mode === 'out') key = (p) => Math.hypot(p[0] - mx, p[1] - my);
  else if (mode === 'diag') key = (p) => p[0] * 0.4 - p[1];   // heat lifting off the grilles
  else if (mode === 'along') {
    // the connector's long axis (principal direction of its outlines), left to right
    let sxx = 0, syy = 0, sxy = 0;
    c.forEach(([x, y]) => { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); });
    const a = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    const ux = Math.abs(Math.cos(a)), uy = Math.sin(a) * Math.sign(Math.cos(a) || 1);
    key = (p) => p[0] * ux + p[1] * uy;
  }
  const k = c.map(key);
  const lo = Math.min(...k), hi = Math.max(...k);
  paths.forEach((p, i) => p.style.setProperty('--o', ((k[i] - lo) / (hi - lo || 1)).toFixed(3)));
}

// the moments, in seconds, at which `most` of a unit's outlines begin to show (each waits --o * 1.2 s in style.css)
function unitBeats(card, most) {
  const o = $$('svg.unit__ico path', card).map((p) => +p.style.getPropertyValue('--o') * 1.2).sort((a, b) => a - b);
  const n = Math.min(most, o.length);
  return Array.from({ length: n }, (_, k) => o[Math.round(k * (o.length - 1) / Math.max(1, n - 1))]);
}

function initUnits() {
  const library = $('.units');
  if (library) ScrollTrigger.create({ trigger: library, start: 'top 80%', end: 'bottom 20%', onToggle: (s) => sound.hold('factory', s.isActive ? 1 : 0) });
  $$('.unit').forEach((card, unit) => {
    const clatter = () => {
      const beats = unitBeats(card, 7), r = card.getBoundingClientRect();
      if (beats.length && !reduced) sound.assemble(unit, beats, 1.9, ((r.left + r.width / 2) / window.innerWidth - 0.5) * 1.2);
    };
    const img = $('img.unit__ico', card);
    if (!img) return;
    // inline the drawing so each outline can be animated (the <img> stays if this fails)
    fetch(img.getAttribute('src')).then((r) => r.text()).then((txt) => {
      const svg = new DOMParser().parseFromString(txt, 'image/svg+xml').documentElement;
      if (svg.nodeName !== 'svg') return;
      svg.classList.add('unit__ico');
      svg.dataset.build = img.dataset.build;
      svg.setAttribute('aria-hidden', 'true');
      img.replaceWith(svg);
      svg.style.setProperty('--w', Math.min(1, svg.viewBox.baseVal.width / UNIT_WIDEST).toFixed(3));
      orderUnitPaths(svg, svg.dataset.build);
    }).catch(() => {});
    // drawn in when first seen; pointing at the card draws it again
    ScrollTrigger.create({ trigger: card, start: 'top 85%', once: true, onEnter: () => { card.classList.add('is-drawn'); clatter(); } });
    card.addEventListener('pointerenter', () => {
      card.classList.remove('is-drawn');
      void card.offsetWidth;
      card.classList.add('is-drawn');
      clatter();
    });
  });
}

/* ------------------------------------------------------------------ */
/* tilt cards                                                          */
/* ------------------------------------------------------------------ */
function initTilt() {
  if (!finePointer) return;
  $$('.tilt').forEach((el) => {
    const rx = gsap.quickTo(el, 'rotationX', { duration: 0.8, ease: 'power3' });
    const ry = gsap.quickTo(el, 'rotationY', { duration: 0.8, ease: 'power3' });
    gsap.set(el, { transformPerspective: 900 });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      ry(((e.clientX - r.left) / r.width - 0.5) * 16);
      rx(-((e.clientY - r.top) / r.height - 0.5) * 12);
    });
    el.addEventListener('pointerleave', () => { rx(0); ry(0); });
  });
}

/* ------------------------------------------------------------------ */
/* marquees — speed reacts to scroll velocity                          */
/* ------------------------------------------------------------------ */
function initMarquees() {
  const items = [];
  $$('[data-marquee]').forEach((m) => {
    const track = $('.marquee__track', m);
    track.innerHTML += track.innerHTML;
    const it = { track, x: 0, speed: parseFloat(m.dataset.speed || 0.8), dir: 1, visible: false, pace: 1, hold: false, fling: 0 };
    items.push(it);
    ScrollTrigger.create({ trigger: m, start: 'top bottom', end: 'bottom top', onToggle: (s) => { it.visible = s.isActive; } });
    // a photo strip that opens in the viewer can also be handled by hand
    if (m.hasAttribute('data-lightbox')) grabMarquee(m, it);
  });
  const contact = $('.contact__marquee-track');
  const ci = { track: contact, x: 0, speed: 1.1, dir: 1, visible: true, pace: 1, hold: false, fling: 0 };
  items.push(ci);
  let vel = 0;
  lenis.on('scroll', (l) => { vel = l.velocity; });
  gsap.ticker.add(() => {
    items.forEach((it) => {
      if (!it.visible) return;
      if (Math.abs(vel) > 0.5) it.dir = vel > 0 ? 1 : -1;
      // the drift eases to a stop while held and picks back up after
      it.pace += ((it.hold ? 0 : 1) - it.pace) * 0.06;
      it.x -= (it.speed + Math.abs(vel) * 0.25) * it.dir * it.pace;
      it.x += it.fling; it.fling *= 0.94;
      if (Math.abs(it.fling) < 0.05) it.fling = 0;
      const half = it.track.scrollWidth / 2;
      while (it.x <= -half) it.x += half;
      while (it.x > 0) it.x -= half;
      it.track.style.transform = `translate3d(${it.x}px,0,0)`;
    });
  });
}

// drag or swipe the strip sideways (with a fling), or scroll it with a sideways wheel / trackpad.
// Hovering parks the drift so a picture can be clicked; the pointer is only captured once it has
// really moved, so a plain click still opens the viewer.
function grabMarquee(m, it) {
  let down = false, dragging = false, moved = false, sx = 0, lx = 0, v = 0, pid = 0;
  const mouse = (e) => e.pointerType === 'mouse';
  m.addEventListener('pointerenter', (e) => { if (mouse(e)) it.hold = true; });
  m.addEventListener('pointerleave', (e) => { if (mouse(e) && !down) it.hold = false; });
  m.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    down = true; dragging = moved = false; sx = lx = e.clientX; v = 0; pid = e.pointerId;
    it.fling = 0; it.hold = true;
  });
  m.addEventListener('pointermove', (e) => {
    if (!down) return;
    if (!dragging) {
      if (Math.abs(e.clientX - sx) < 6) return;
      dragging = moved = true;
      m.setPointerCapture(pid);
      m.classList.add('is-dragging');
      m.dataset.cursor = 'drag';
    }
    const dx = e.clientX - lx; lx = e.clientX;
    it.x += dx;
    v = v * 0.4 + dx * 0.6;
  });
  const end = (e) => {
    if (!down) return;
    down = false;
    if (dragging) { it.fling = v; m.classList.remove('is-dragging'); m.dataset.cursor = 'view'; }
    dragging = false;
    // touch has no hover: the drift resumes once the fling settles
    it.hold = mouse(e) && m.matches(':hover');
  };
  m.addEventListener('pointerup', end);
  m.addEventListener('pointercancel', end);
  m.addEventListener('dragstart', (e) => e.preventDefault());
  // the end of a drag is not a click on a photo
  m.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  m.addEventListener('wheel', (e) => {
    const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (e.shiftKey ? e.deltaY : 0);
    if (!dx) return;   // vertical wheel keeps scrolling the page
    e.preventDefault(); e.stopPropagation();
    it.x -= dx;
  }, { passive: false });
}

/* ------------------------------------------------------------------ */
/* panorama drag (Helsinki)                                            */
/* ------------------------------------------------------------------ */
function initPano() {
  $$('[data-pano]').forEach((pano) => {
    const track = $('.pano__track', pano);
    // the pointer is only captured once it has really moved, so a plain click opens the picture (initLightbox)
    let drag = 0, scroll = 0, down = false, dragging = false, sx = 0, lx = 0, v = 0;
    const max = () => Math.max(0, track.scrollWidth - window.innerWidth);
    const apply = () => {
      const x = gsap.utils.clamp(-max(), 0, -scroll * max() * 0.7 + drag);
      track.style.transform = `translate3d(${x}px,0,0)`;
    };
    ScrollTrigger.create({ trigger: pano, start: 'top bottom', end: 'bottom top', onUpdate: (s) => { scroll = s.progress; apply(); } });
    pano.addEventListener('pointerdown', (e) => { down = true; dragging = false; sx = lx = e.clientX; v = 0; });
    pano.addEventListener('pointermove', (e) => {
      if (!down) return;
      if (!dragging && Math.abs(e.clientX - sx) > 6) { dragging = true; pano.setPointerCapture(e.pointerId); }
      if (!dragging) return;
      v = e.clientX - lx; lx = e.clientX;
      drag = gsap.utils.clamp(-max(), max(), drag + v);
      apply();
    });
    const end = () => {
      if (!down) return;
      down = false;
      if (!dragging) return;
      const glide = () => { drag = gsap.utils.clamp(-max(), max(), drag + v); v *= 0.93; apply(); if (Math.abs(v) > 0.3) requestAnimationFrame(glide); };
      glide();
    };
    pano.addEventListener('pointerup', end);
    pano.addEventListener('pointercancel', end);
    pano.addEventListener('pointerleave', end);
    track.querySelector('img').addEventListener('load', apply);
  });
}

/* ------------------------------------------------------------------ */
/* skills meters                                                       */
/* ------------------------------------------------------------------ */
function initMeters() {
  $$('.meter').forEach((m) => {
    const i = $('i', m);
    const lvl = +m.dataset.level;
    i.innerHTML = '<b></b>'.repeat(5);
    i.setAttribute('aria-label', tr('# of 5').replace('#', lvl));
    const bs = $$('b', i);
    ScrollTrigger.create({
      trigger: m, start: 'top 90%', once: true,
      onEnter: () => bs.forEach((b, k) => { if (k < lvl) setTimeout(() => b.classList.add('on'), 120 + k * 90); }),
    });
    linkProjects(m);
  });
}

// a click on a skill opens the links to the projects that use it (data-projects in index.html);
// their numbers and names come from the cube menu
function linkProjects(m) {
  const items = (m.dataset.projects || '').split(' ').map((id) => id && $(`.cm-item[href="#${id}"]`)).filter(Boolean);
  if (!items.length) return;
  const name = $('span', m);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'meter__btn';
  btn.setAttribute('aria-expanded', 'false');
  name.replaceWith(btn);
  btn.append(name);
  btn.insertAdjacentHTML('beforeend', '<span class="meter__plus" aria-hidden="true">+</span>');
  const list = document.createElement('div');
  list.className = 'meter__links';
  list.hidden = true;
  const ul = document.createElement('ul');
  items.forEach((it) => {
    const a = document.createElement('a');
    a.href = it.getAttribute('href');
    ['.cm-num', '.cm-name'].forEach((s) => {
      const t = document.createElement('span');
      if (s === '.cm-num') t.className = 'px';
      t.textContent = $(s, it).textContent;
      a.append(t);
    });
    const li = document.createElement('li');
    li.append(a);
    ul.append(li);
  });
  list.append(ul);
  m.after(list);
  m.classList.add('has-projects');
  btn.addEventListener('click', () => {
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    gsap.killTweensOf(list);
    if (open) {
      const from = list.hidden ? 0 : list.offsetHeight;
      list.hidden = false;
      gsap.fromTo(list, { height: from }, { height: 'auto', duration: reduced ? 0 : 0.6, ease: 'expo.out', onComplete: () => ScrollTrigger.refresh() });
    } else {
      gsap.to(list, { height: 0, duration: reduced ? 0 : 0.45, ease: 'expo.inOut', onComplete: () => { list.hidden = true; ScrollTrigger.refresh(); } });
    }
  });
}

/* ------------------------------------------------------------------ */
/* experience accordions (animated <details>)                          */
/* ------------------------------------------------------------------ */
function initDetails() {
  $$('.xp, .rights').forEach((d) => {
    const sum = $('summary', d);
    const body = $('.xp__body, .rights__body', d);
    // the music rights open at the very end of the page: follow them down
    const opened = () => { ScrollTrigger.refresh(); if (d.matches('.rights')) { lenis.resize(); lenis.scrollTo('bottom', { duration: 0.8 }); } };
    sum.addEventListener('click', (e) => {
      e.preventDefault();
      if (d.open) {
        gsap.to(body, { height: 0, duration: 0.6, ease: 'expo.inOut', onComplete: () => { d.open = false; body.style.height = ''; ScrollTrigger.refresh(); } });
      } else {
        d.open = true;
        gsap.fromTo(body, { height: 0 }, { height: 'auto', duration: 0.8, ease: 'expo.out', onComplete: opened });
        gsap.from($('p', body), { y: 20, opacity: 0, duration: 0.8, ease: 'expo.out' });
      }
    });
  });
}

/* ------------------------------------------------------------------ */
/* contact                                                             */
/* ------------------------------------------------------------------ */
function initContact() {
  gsap.from('.contact__mail', { yPercent: 60, opacity: 0, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: '.contact', start: 'top 40%', once: true } });
}

/* ------------------------------------------------------------------ */
/* phone lightbox: tap an image to study it full screen                */
/* ------------------------------------------------------------------ */
// every group of hand sketches on the page: opening one, or going on to the next, sounds like paper
const SKETCHES = '.sketches__row, .sketch-row, .sk-grid__inner, .rail--dev, .triptych';
function initLightbox() {
  const touchLike = window.matchMedia('(max-width: 820px), (pointer: coarse)');
  const lb = document.createElement('div');
  lb.className = 'lb';
  lb.setAttribute('role', 'dialog');
  lb.setAttribute('aria-modal', 'true');
  lb.setAttribute('aria-label', 'Image viewer');
  lb.innerHTML = `
    <div class="lb__stage">
      <img class="lb__img" alt="">
      <div class="lb__live" hidden>
        <canvas></canvas><video muted loop playsinline disablepictureinpicture aria-hidden="true"></video>
        <button class="egg" type="button" aria-label="Figure on the balcony above entrance C: play a sound"></button>
      </div>
    </div>
    <button class="lb__nav lb__nav--prev" type="button" aria-label="Previous image">←</button>
    <button class="lb__nav lb__nav--next" type="button" aria-label="Next image">→</button>
    <div class="lb__bar">
      <span class="lb__count px"></span>
      <button class="lb__close" type="button" aria-label="Close image viewer">✕</button>
    </div>
    <p class="lb__cap"></p>
    <p class="lb__hint px"></p>`;
  translate(lb);
  document.body.appendChild(lb);
  const stage = $('.lb__stage', lb);
  const img = $('.lb__img', lb);
  const cap = $('.lb__cap', lb);
  const count = $('.lb__count', lb);

  let group = [], idx = 0;
  // view transform
  let s = 1, tx = 0, ty = 0;
  let view = img;   // the picture, or the stand for a playing animation
  let over = null;   // the moving routes over a floor plan
  const apply = (anim) => {
    view.style.transition = anim ? 'transform .3s cubic-bezier(.16,1,.3,1)' : 'none';
    view.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
    view.style.setProperty('--s', s);
    if (over) Object.assign(over.svg.style, { transition: view.style.transition, transform: view.style.transform });
  };
  const clampPan = () => {
    const r = stage.getBoundingClientRect();
    const w = view.offsetWidth * s, h = view.offsetHeight * s;
    const mx = Math.max(0, (w - r.width) / 2), my = Math.max(0, (h - r.height) / 2);
    tx = Math.max(-mx, Math.min(mx, tx));
    ty = Math.max(-my, Math.min(my, ty));
  };
  const reset = () => { s = 1; tx = 0; ty = 0; apply(false); };

  // an animation opens without stopping: the viewer mirrors the one playing on the page, and
  // hands over to the full-size film at the moment both show the same frame
  const live = $('.lb__live', lb), mirror = $('canvas', live), film = $('video', live), liveEgg = $('.egg', live);
  const brush = mirror.getContext('2d');
  let source = null, raf = 0, fade = 0;
  film.muted = true;
  const stopLive = () => {
    clearTimeout(fade);
    if (!source) return;
    cancelAnimationFrame(raf);
    loops.get(source).hold(false);
    source = null;
    film.pause(); film.removeAttribute('src'); film.load();
    live.classList.remove('is-film');
  };
  const startLive = (video, still) => {
    source = video;
    const loop = loops.get(video);
    loop.hold(true);
    let at = -1, lead = 0.5, started = false;   // the moment the film is waiting at, and how far ahead that is
    const paint = (pic, w, h) => {
      if (mirror.width !== w || mirror.height !== h) { mirror.width = w; mirror.height = h; }
      brush.drawImage(pic, 0, 0, w, h);
    };
    if (still.naturalWidth) paint(still, still.naturalWidth, still.naturalHeight);
    const frame = () => {
      if (source !== video) return;
      if (video.readyState >= 2 && video.videoWidth) {
        // the phone's film covers only its part of the picture; the still around it moves once the full film takes over
        if (!video.closest('.is-cut')) paint(video, video.videoWidth, video.videoHeight);
        else brush.drawImage(video, NEAR.x * mirror.width, NEAR.y * mirror.height, NEAR.w * mirror.width, NEAR.h * mirror.height);
      }
      if (film.readyState >= 1 && !started && video.duration) {
        const d = video.duration;
        const late = at < 0 ? 1 : ((video.currentTime - at + d * 1.5) % d) - d / 2;   // > 0 once the page has reached it
        if (late > 0.2) { at = (video.currentTime + lead) % d; film.currentTime = at; lead = Math.min(4, lead * 1.6); }   // a slow device gets longer
        else if (late >= 0 && !film.seeking && film.readyState >= 3) {
          started = true;
          film.play().catch(() => { started = false; at = -1; });
        }
      }
      if (started && !film.paused && film.currentTime !== at) { live.classList.add('is-film'); return; }
      raf = requestAnimationFrame(frame);
    };
    frame();
    loop.full().then((url) => { if (source === video) film.src = url; }).catch(() => {});   // the mirror carries on
  };
  // the figure on the balcony answers here too
  const tapEgg = () => {
    const egg = source && $('[data-egg]', source.closest('figure'));
    if (!egg) return;
    egg.click();
    liveEgg.classList.remove('is-playing'); void liveEgg.offsetWidth;
    liveEgg.classList.toggle('is-playing', egg.classList.contains('is-playing'));
  };
  liveEgg.addEventListener('click', (e) => { e.stopPropagation(); tapEgg(); });

  const captionOf = (el) => {
    // loose images in a marked gallery speak for themselves (their alt), not for the whole project
    const prog = el.closest('.program');   // the programme viewer: the name picked in its list
    if (prog) return $('.prog.is-active .prog__t', prog).textContent.trim();
    const fig = el.closest('figure, .card, .sol') || (el.closest('[data-lightbox]') ? null : el.closest('article:not(.project)'));
    const fc = fig && fig.querySelector('figcaption, h4');
    return (fc ? fc.textContent : el.alt || '').trim().replace(/\s+/g, ' ');
  };
  const show = (i) => {
    idx = (i + group.length) % group.length;
    const el = group[idx];
    // a high-resolution scan, where one exists, for studying the detail
    const video = el.parentElement.querySelector(':scope > video[data-loop]');
    const plays = !!video && loops.has(video);
    stopLive();
    if (over) over.remove();
    const routes = planRoutes.get(el.closest('.lift__plan'));
    over = routes ? routes.show(stage) : null;
    if (over) over.svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');   // the picture is shown whole there
    view = plays ? live : img;
    img.hidden = plays; live.hidden = !plays;
    if (plays) startLive(video, el);
    else { img.src = el.dataset.full || el.currentSrc || el.src; img.alt = el.alt || ''; }
    if (el.closest(SKETCHES)) sound.paper();
    cap.textContent = captionOf(el);
    count.textContent = group.length > 1 ? `${idx + 1} / ${group.length}` : '';
    lb.classList.toggle('has-nav', group.length > 1);
    $('.lb__hint', lb).textContent = [touchLike.matches ? 'PINCH TO ZOOM' : 'SCROLL TO ZOOM',
      group.length > 1 && (touchLike.matches ? 'SWIPE FOR NEXT' : '← → FOR NEXT'),
      touchLike.matches ? group.length < 2 && 'SWIPE DOWN TO CLOSE' : 'ESC TO CLOSE'].filter(Boolean).map(tr).join(' · ');
    reset();
  };
  const open = (el) => {
    // a marked gallery steps through itself; elsewhere the whole project is the set (on desktop the
    // animation opens alone, since the drawings around it have their lens)
    const marked = el.closest('[data-lightbox]'), one = !marked && !touchLike.matches && el.closest('.axo, .opens');
    const scope = marked || one || el.closest('.project, section') || document.body;
    // on desktop the renders of one group (.opens side by side) step through each other
    const pics = one && one.matches('.opens') ? [...one.parentElement.children].filter((c) => c.matches('.opens')).flatMap((c) => $$('img', c)) : $$('img', scope);
    // while the programme viewer switches, the outgoing picture is still underneath: leave it out
    group = pics.filter((im) => im === el || !im.matches('.program__view > :not(:last-child)')).filter(eligible).filter((im, k, arr) => arr.findIndex((o) => o.getAttribute('src') === im.getAttribute('src')) === k);
    show(Math.max(0, group.findIndex((im) => im.getAttribute('src') === el.getAttribute('src'))));
    lb.classList.add('is-open');
    document.body.classList.add('lb-open');
    lenis.stop();
    $('.lb__close', lb).focus({ preventScroll: true });
  };
  const close = () => {
    lb.classList.remove('is-open');
    document.body.classList.remove('lb-open');
    fade = setTimeout(() => { stopLive(); if (over) { over.remove(); over = null; } }, 350);   // still moving while the viewer fades out
    lenis.start();
  };
  const eligible = (im) => im.closest('main, .cube-note') && !im.closest('.lb, .hero, .lift__stage') && im.naturalWidth !== 1;

  // a tap, not the end of a drag or scroll, opens the viewer
  let downX = 0, downY = 0;
  document.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; }, true);
  document.addEventListener('click', (e) => {
    if (lb.classList.contains('is-open')) return;
    const card = e.target.closest('.rail__item, [data-lightbox] figure, .pano__track'); // rail pictures and the panorama let the tap through to their card
    const im = e.target.closest('img') || (card && card.querySelector('img'));
    if (!im || !eligible(im) || e.target.closest('a, button')) return;
    // phones open any picture; on desktop only the marked galleries, the renders and other single pictures (.opens) do (drawings keep their lens)
    if (!touchLike.matches && !im.closest('[data-lightbox], .axo, .opens')) return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 10) return;
    e.preventDefault();
    open(im);
  });

  $$('.axo__open').forEach((b) => b.addEventListener('click', () => open($('img', b.closest('.axo')))));
  $$('.cube-note__pic').forEach((b) => b.addEventListener('click', () => open($('img', b))));
  $('.lb__close', lb).addEventListener('click', close);
  $('.lb__nav--prev', lb).addEventListener('click', () => show(idx - 1));
  $('.lb__nav--next', lb).addEventListener('click', () => show(idx + 1));
  // clicking the dark area around the picture closes it
  stage.addEventListener('click', (e) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) >= 8) return;
    const on = (el) => {
      const r = el.getBoundingClientRect();
      return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    };
    if (source && on(liveEgg)) tapEgg();
    else if (!on(view) && s <= 1.01) close();
  });
  // mouse wheel zooms around the pointer
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    const ns = Math.max(1, Math.min(6, s * Math.exp(-e.deltaY * 0.0015)));
    const cx = e.clientX - r.left - r.width / 2, cy = e.clientY - r.top - r.height / 2;
    tx = cx - (cx - tx) * (ns / s);
    ty = cy - (cy - ty) * (ns / s);
    s = ns;
    if (s <= 1.001) { tx = 0; ty = 0; }
    clampPan(); apply(false);
  }, { passive: false });
  document.addEventListener('keydown', (e) => {
    if (!lb.classList.contains('is-open')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight') show(idx + 1);
    if (e.key === 'ArrowLeft') show(idx - 1);
  });

  // gestures: pinch, pan, double-tap zoom, swipe to change or close
  const pts = new Map();
  let start = null, lastTap = 0;
  const mid = () => { const a = [...pts.values()]; return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) }; };
  stage.addEventListener('pointerdown', (e) => {
    stage.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { const m = mid(); start = { kind: 'pinch', d: m.d, s, tx, ty, x: m.x, y: m.y }; }
    else start = { kind: 'pan', x: e.clientX, y: e.clientY, tx, ty, t: performance.now() };
  });
  stage.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !start) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (start.kind === 'pinch' && pts.size === 2) {
      const m = mid();
      const r = stage.getBoundingClientRect();
      const ns = Math.max(1, Math.min(6, start.s * (m.d / start.d)));
      // keep the point between the fingers under the fingers
      const cx = start.x - r.left - r.width / 2, cy = start.y - r.top - r.height / 2;
      tx = cx - (cx - start.tx) * (ns / start.s) + (m.x - start.x);
      ty = cy - (cy - start.ty) * (ns / start.s) + (m.y - start.y);
      s = ns; clampPan(); apply(false);
    } else if (start.kind === 'pan') {
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (s > 1.01) { tx = start.tx + dx; ty = start.ty + dy; clampPan(); }
      else { tx = dx; ty = Math.max(0, dy); }   // preview the swipe
      apply(false);
    }
  });
  const end = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (!start) return;
    if (start.kind === 'pinch') { if (pts.size < 2) start = null; if (s < 1.05) reset(); return; }
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    const quick = performance.now() - start.t < 400;
    start = null;
    if (s <= 1.01) {
      if (dy > 110 && Math.abs(dy) > Math.abs(dx)) { close(); return; }
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) && group.length > 1) { show(idx + (dx < 0 ? 1 : -1)); return; }
      tx = 0; ty = 0; apply(true);
    }
    // double tap toggles a 2.5x zoom at the tapped point
    if (quick && Math.hypot(dx, dy) < 8) {
      const now = performance.now();
      if (now - lastTap < 300) {
        const r = stage.getBoundingClientRect();
        if (s > 1.01) reset();
        else {
          const cx = e.clientX - r.left - r.width / 2, cy = e.clientY - r.top - r.height / 2;
          s = 2.5; tx = -cx * 1.5; ty = -cy * 1.5; clampPan();
        }
        apply(true);
        lastTap = 0;
      } else lastTap = now;
    }
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
}

/* ------------------------------------------------------------------ */
/* the figure on the balcony: a click plays a short sound              */
/* ------------------------------------------------------------------ */
function initEgg() {
  const btn = $('[data-egg]');
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!btn || !AC) return;
  let ctx, file, master, timer, turn = 0;
  // the recording named in data-egg, if that file is there; otherwise the chime below
  const load = () => fetch(btn.dataset.egg)
    .then((r) => { if (!r.ok) throw new Error('no recording'); return r.arrayBuffer(); })
    .then((b) => ctx.decodeAudioData(b)).catch(() => null);
  // an original chime: soft bells over a low hum. [start, frequency, length, level]
  const NOTES = [[0, 392, 1.1, 0.5], [0.16, 440, 1.1, 0.45], [0.32, 659.26, 1.4, 0.5], [0.72, 554.37, 1.9, 0.5], [0.72, 220, 2.2, 0.3]];
  const chime = (out) => {
    const t0 = ctx.currentTime + 0.03;
    NOTES.forEach(([at, f, len, lv]) => [[1, 1], [2, 0.28], [4.02, 0.09]].forEach(([k, a]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * k;
      g.gain.setValueAtTime(0, t0 + at);
      g.gain.linearRampToValueAtTime(lv * a, t0 + at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len / Math.sqrt(k));
      o.connect(g).connect(out); o.start(t0 + at); o.stop(t0 + at + len);
    }));
    return 3;
  };
  btn.addEventListener('click', async () => {
    if (sound.muted()) return;
    const me = ++turn;
    ctx = ctx || new AC();
    ctx.resume();
    if (master) { master.gain.setTargetAtTime(0, ctx.currentTime, 0.02); master = null; }   // a second click starts over
    btn.classList.remove('is-playing'); void btn.offsetWidth; btn.classList.add('is-playing');
    const buf = await (file = file || load());
    if (me !== turn) return;
    const out = master = ctx.createGain();
    out.gain.value = 0.5; out.connect(ctx.destination);
    let len;
    if (buf) {
      // quiet and loud recordings come out at the same comfortable level
      let peak = 0.01;
      for (let c = 0; c < buf.numberOfChannels; c++) for (const v of buf.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
      out.gain.value = Math.min(4, 0.6 / peak);
      const n = ctx.createBufferSource(); n.buffer = buf; n.connect(out); n.start(); len = buf.duration;
    }
    else len = chime(out);
    btn.dataset.source = buf ? 'recording' : 'chime';
    sound.duck(len);
    clearTimeout(timer); timer = setTimeout(() => btn.classList.remove('is-playing'), Math.max(2, len) * 1000);
  });
}

/* ------------------------------------------------------------------ */
/* TORXA: simulation, 3D catalogue, final sleeve, sleeve maker         */
/* ------------------------------------------------------------------ */
function initTorxa() {
  createTorxa($('#torxa'), {
    ticker: gsap.ticker, lenis, reduced, finePointer,
    webgl: !!hero, // the drawings stay where the browser has no WebGL
    onLayout: () => ScrollTrigger.refresh(),
  });
}

/* refresh trigger positions as lazy images land */
function initLazyRefresh() {
  let t;
  const refresh = () => { clearTimeout(t); t = setTimeout(() => ScrollTrigger.refresh(), 250); };
  $$('img').forEach((img) => { if (!img.complete) img.addEventListener('load', refresh, { once: true }); });
  window.addEventListener('load', refresh);
}

/* ------------------------------------------------------------------ */
/* boot                                                                */
/* ------------------------------------------------------------------ */
window.scrollTo(0, 0);
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

initLang(() => ready);
document.fonts.ready.then(() => {
  initCursor();
  initMagnetic();
  initHudGlow();
  initHud();
  initHeroScroll();
  initNavFold();
  initJump();
  initSound();
  initTorxa(); // first of the sections: it changes the height of the page
  initOpeners();
  initGlobes(reduced);
  initReveals();
  initCubeMenu();
  initLens();
  initLoops();
  initRails();
  initStepper();
  initHScroll();
  initCommuters();
  initDevCycle();
  initCycle();
  initProgram();
  initLift();
  initTilt();
  initUnits();
  initMarquees();
  initPano();
  initMeters();
  initPlaces($('.places'), { reduced, finePointer });
  initRights();
  initDetails();
  initContact();
  initLightbox();
  initEgg();
  initLazyRefresh();
  ScrollTrigger.sort();
  ScrollTrigger.refresh();
});

// the note about the theme songs comes first
Promise.resolve(window.noteAnswer).then(runLoader).then(intro);
