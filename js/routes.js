// The routes on the Helsinki floor plans. They are David's own dashed lines from the competition boards, taken out of the
// plan pictures and drawn over them, so they can move: a floor's routes set off from where they start, and once an arrow
// has arrived its dashes keep walking towards it. A route with an arrow at both ends walks one way, then the other.
import { ROUTES } from './plan-routes.js';

const COLORS = { visitors: '#d7436a', events: '#a075c6', staff: '#6a8ccb', workshops: '#81ab26', library: '#ee9f51', restaurant: '#17c9d1', technical: '#909090' };   // as in the key under the plans
const DASH = 15.5, STEP = DASH * 2;   // dash and gap as drawn, in units of the picture (2200 wide)
const WALK = 52, RUN = 520, TURN = 5;    // units a second when walking and when setting off; seconds before a two-way route turns round
const NS = 'http://www.w3.org/2000/svg';
const el = (name, attrs, parent) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };

// an arrow head at point 0 of the line, looking back along it
const head = (pts) => {
  const [x, y] = pts[0];
  const from = pts.find((p) => Math.hypot(p[0] - x, p[1] - y) > 9) || pts[pts.length - 1];
  const a = Math.atan2(from[1] - y, from[0] - x), at = (d) => `${(x + 19 * Math.cos(a + d)).toFixed(1)} ${(y + 19 * Math.sin(a + d)).toFixed(1)}`;
  return `M${at(0.72)}L${x} ${y}L${at(-0.72)}`;
};
const read = (key) => (ROUTES[key] || []).map(([who, points, both]) => {
  const pts = points.split(' ').map((p) => p.split(',').map(Number));
  const length = pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
  return { color: COLORS[who], both, length, time: Math.min(2.4, Math.max(0.7, length / RUN)), d: `M${pts.map((p) => p.join(' ')).join('L')}`, end: head([...pts].reverse()), start: both ? head(pts) : '' };
});
// the dashes between the start of the line and `r`, moved on by `shift`
const upTo = (r, shift) => {
  const out = [];
  let at = 0;
  for (let a = (shift % STEP) - STEP; a < r; a += STEP) {
    const from = Math.max(0, a), to = Math.min(r, a + DASH);
    if (to <= from) continue;
    out.push((from - at).toFixed(1), (to - from).toFixed(1));
    at = to;
  }
  return `0 ${out.join(' ')}${out.length ? ' ' : ''}99999${out.length ? '' : ' 0 99999'}`;
};

export function createRoutes(still) {
  let list = [], t = 0;
  const views = new Set();   // the same routes over the plan, in the magnifier and in the full-screen viewer
  const fill = (view) => {
    const old = view.now;
    if (old) { old.classList.add('is-gone'); setTimeout(() => old.remove(), 450); }
    view.now = el('g', {}, view.svg);
    view.parts = list.map((r) => {
      const g = el('g', { stroke: r.color }, view.now);
      const line = el('path', { d: r.d, 'stroke-dasharray': still ? `${DASH} ${DASH}` : '0 99999' }, g);
      if (r.start) el('path', { d: r.start }, g);
      const end = el('path', { d: r.end, class: 'routes__end' }, g);
      if (still || t > r.time) end.classList.add('is-there');
      return { line, end, done: false };
    });
  };
  const paint = (view) => list.forEach((r, i) => {
    const p = view.parts[i], u = Math.min(1, t / r.time);
    // two-way routes swing: the way they have come is a smooth wave
    const walked = r.both && t > r.time ? r.time * WALK + (WALK * TURN / Math.PI) * 1.5 * Math.sin((t - r.time) * Math.PI / TURN) : t * WALK;
    if (u < 1) { p.line.setAttribute('stroke-dasharray', upTo(r.length * u * (2 - u), walked)); return; }
    if (!p.done) { p.done = true; p.line.setAttribute('stroke-dasharray', `${DASH} ${DASH}`); p.end.classList.add('is-there'); }
    p.line.setAttribute('stroke-dashoffset', (-(walked % STEP)).toFixed(1));
  });
  return {
    play(key) { list = read(key); t = still ? 0 : -0.25; views.forEach(fill); },   // the plan underneath fades in first
    step(dt) { if (still) return; t += Math.min(dt, 0.1); if (t > 0) views.forEach((v) => { if (!v.when || v.when()) paint(v); }); },
    // `when` says whether this copy can be seen at the moment
    show(parent, before = null, when = null) {
      const view = { svg: el('svg', { class: 'routes', viewBox: '0 0 2200 2192', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' }), when };
      parent.insertBefore(view.svg, before);
      views.add(view); fill(view);
      return { svg: view.svg, remove() { views.delete(view); view.svg.remove(); } };
    },
  };
}
