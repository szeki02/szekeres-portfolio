// The site in three languages. English is what index.html and the scripts say; js/lang/hu.js and js/lang/es.js hold
// the same texts as pairs, 'English': 'translation'. A text without a pair stays English, so after changing an English
// text, change its pair too. Open the page with ?lang=hu&check to list the texts without one in the console.
// The language itself is picked in the head of index.html: ?lang=, or else the last choice, or else English.
export const lang = document.documentElement.lang || 'en';
export const locale = { en: 'en-US', hu: 'hu-HU', es: 'es-ES' }[lang] || 'en-US';

const pairs = lang === 'en' ? {} : await import(`./lang/${lang}.js`).then((m) => m.default).catch((err) => { console.warn('translation unavailable', err); return {}; });
const missing = new Set();

// one text, for the scripts
export function t(text) {
  const key = text.trim().replace(/\s+/g, ' ');
  const to = pairs[key];
  if (to === undefined) { if (lang !== 'en' && /\p{L}{2}/u.test(key)) missing.add(key); return text; }
  return text.replace(/^(\s*)[\s\S]*?(\s*)$/, (_, a, b) => a + to + b);
}

// everything inside an element. A text with nothing but plain <b>, <strong>, <em>, <small> or <br> in it is one piece
// with those tags in its key; otherwise every stretch of text is on its own
const PLAIN = ['B', 'STRONG', 'EM', 'SMALL', 'BR'];
const ATTRS = ['alt', 'aria-label', 'aria-valuetext', 'data-name', 'data-coords'];
export function translate(root) {
  if (lang === 'en') return;
  const walk = (el) => {
    if (/^(SCRIPT|STYLE|CANVAS)$/i.test(el.nodeName) && !el.attributes.length) return;
    ATTRS.forEach((a) => { const v = el.getAttribute(a); if (v) el.setAttribute(a, t(v)); });
    if (/^(SCRIPT|STYLE)$/i.test(el.nodeName) || el.matches('.welcome, .lang-pick')) return;
    if (el.dataset && el.dataset.key) { const to = t(el.dataset.key); if (to !== el.dataset.key) el.textContent = to; return; }   // one English word with two meanings
    const texts = [...el.childNodes].filter((n) => n.nodeType === 3 && n.data.trim());
    if (texts.length && el.children.length && [...el.children].every((c) => PLAIN.includes(c.nodeName) && !c.attributes.length)) { el.innerHTML = t(el.innerHTML); return; }
    texts.forEach((n) => { n.data = t(n.data); });
    [...el.children].forEach(walk);
  };
  walk(root);
}

if (lang !== 'en') {
  translate(document.body);
  document.title = t(document.title);
  document.querySelectorAll('meta[name="description"], meta[property="og:title"]').forEach((m) => { m.content = t(m.content); });
  if (/[?&]check\b/.test(location.search)) window.addEventListener('load', () => setTimeout(() => console.log('without translation:', [...missing]), 3000));
}

document.querySelectorAll('.lang-pick a').forEach((a) => { if (a.dataset.lang === lang) a.setAttribute('aria-current', 'true'); });

/* ---- the switch (.lang-pick, in the top bar) ---- */
// The page loads again in the other language and goes back to where the visitor was. Texts differ in length, so the
// place is remembered as the block in the middle of the screen and how far down in it that was.
const KEY = 'lang-place';
const blocks = () => [...document.querySelectorAll('.p-open, .p-body > *, [data-chapter]:not(.project)')].map((el) => el.closest('.pin-spacer') || el);
const topOf = (el) => el.getBoundingClientRect().top + window.scrollY;

export function initLang(settled) {
  document.querySelectorAll('.lang-pick a').forEach((a) => a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    if (a.hash || a.getAttribute('aria-current')) return;
    const to = a.dataset.lang, mid = window.innerHeight / 2, at = window.scrollY + mid;
    try {
      localStorage.setItem('lang', to);
      if (settled()) {
        const list = blocks(), i = list.reduce((last, el, k) => (topOf(el) <= at ? k : last), 0);
        sessionStorage.setItem(KEY, JSON.stringify({ i, part: (at - topOf(list[i])) / Math.max(1, list[i].offsetHeight) }));
      }
    } catch { /* private window: the address still carries the language */ }
    const url = new URL(location.href);
    url.searchParams.set('lang', to);
    location.replace(url);
  }));
}

// where to go back to after a switch, as a function that is read again while the page grows; null on an ordinary visit
export function placeBefore() {
  let was = null;
  try { was = JSON.parse(sessionStorage.getItem(KEY)); sessionStorage.removeItem(KEY); } catch { /* private window */ }
  if (!was) return null;
  return () => { const el = blocks()[was.i]; return el ? Math.max(0, topOf(el) + was.part * el.offsetHeight - window.innerHeight / 2) : 0; };
}
