// The commuter simulation of Design Studio V: 3,754 students of the university over one day in Veszprém.
// The simulation itself runs in the Veszprem_Commuters project; tools/commuter_data.py packs its result into
// assets/commuters.json and this file replays it over the 3D city of js/commuter-scene.js, whose ground
// (assets/commuters-ground.json) comes from tools/commuter_ground.py. Units are metres from Building O and seconds after midnight.
import { light } from './device.js';
import { t as tr } from './i18n.js';   // t is the time of day here
import { createScene } from './commuter-scene.js';

const DAY = 86400, STEP = 300;
// what moves on the map: walking, bike, city bus, coach and train, car
export const MODES = [['Walking', '#d8b25a'], ['Bike', '#4a86d8'], ['City bus', '#ec4f1c'], ['Coach and train', '#2f9e6e'], ['Car', '#b565a7']];
const GROUP = [0, 1, 2, 3, 3, 4];      // the simulation's walk, bike, bus, coach, train, car
// local: Building O in the middle, with the streets around it. The map opens on it. Each view: what it holds, then the
// bearing it is seen from (0 is from the south) and how steeply
const VIEWS = { local: [-190, -190, 190, 190, 0.38, 0.7], campus: [-330, -190, 690, 520, 0.38, 0.75], city: [-1500, -1100, 2700, 3300, 0.38, 0.8], region: [-33000, -25000, 41000, 25000, 0.2, 0.85] };
const FG = '241,239,234', ORANGE = '#f28a00', MAP = '#151515', QUARTER = '182,215,194', RED = '255,96,100', STOP = '#ff3238';

export const clock = (s) => { const m = Math.floor(s / 60) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };

function polyline(d) {
  const n = d.length / 2, xy = new Float32Array(d.length), at = new Float32Array(n);
  let x = 0, y = 0;
  for (let i = 0; i < n; i++) {
    x += d[2 * i]; y += d[2 * i + 1];
    xy[2 * i] = x; xy[2 * i + 1] = y;
    if (i) at[i] = at[i - 1] + Math.hypot(d[2 * i], d[2 * i + 1]);
  }
  return { xy, at, len: at[n - 1] };
}
// the point s metres along a line
function along(l, s, out) {
  const { xy, at } = l;
  let lo = 0, hi = at.length - 1;
  if (s <= 0 || !hi) { out.x = xy[0]; out.y = xy[1]; return; }
  if (s >= at[hi]) { out.x = xy[2 * hi]; out.y = xy[2 * hi + 1]; return; }
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (at[mid] <= s) lo = mid; else hi = mid; }
  const f = (s - at[lo]) / (at[hi] - at[lo] || 1);
  out.x = xy[2 * lo] + f * (xy[2 * hi] - xy[2 * lo]);
  out.y = xy[2 * lo + 1] + f * (xy[2 * hi + 1] - xy[2 * lo + 1]);
}
function trace(path, d, close) {
  let x = 0, y = 0;
  for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; if (i) path.lineTo(x, y); else path.moveTo(x, y); }
  if (close) path.closePath();
}

function unpack(D) {
  const lines = D.lines.map(polyline);
  const vehicles = D.vehicles.map((v) => ({
    group: GROUP[v.m], label: v.m === 2 ? v.n : v.m === 3 ? tr('COACH') : tr('TRAIN'), line: polyline(v.p), stops: v.s, tm: v.tm,
    // each run: arrival and departure at every stop
    runs: v.r.map((r) => { let t = 0; return Int32Array.from(r, (d) => (t += d)); }),
  }));
  const students = D.agents.map((a) => {
    const trips = [];
    let i = 2;
    while (i < a.length) {
      const trip = { out: a[i] === 0, dep: a[i + 1], end: a[i + 1], legs: [] };
      let left = a[i + 2];
      for (i += 3; left; left--) {
        const [mode, dur] = [a[i], a[i + 1]];
        const leg = { mode, start: trip.end, end: trip.end + dur, line: null, back: false, veh: -1, run: 0, group: 0 };
        // a ride has a vehicle and its run, everything else a line
        if (mode >= 2 && mode <= 4) { leg.veh = a[i + 2]; leg.run = a[i + 3]; i += 4; }
        else { const l = a[i + 2]; leg.back = l < 0; leg.line = lines[l < 0 ? -1 - l : l]; i += 3; }
        trip.end = leg.end;
        trip.legs.push(leg);
      }
      // waiting and parking belong to what is waited for or parked
      const main = trip.legs.reduce((g, l) => (l.mode <= 5 ? Math.max(g, GROUP[l.mode]) : g), 0);
      trip.legs.forEach((l) => { l.group = l.mode <= 5 ? GROUP[l.mode] : main; });
      trips.push(trip);
    }
    return { b: a[0], trips, x: 0, y: 0, leg: null };
  });

  const faculty = D.faculty.map((f) => ({ key: f.k, x: f.c[0], y: f.c[1], p: f.p }));

  // how many are on the way at every fifth minute, by mode
  const series = MODES.map(() => new Uint16Array(DAY / STEP + 1));
  students.forEach((s) => s.trips.forEach((t) => t.legs.forEach((l) => {
    for (let k = Math.ceil(l.start / STEP); k * STEP < l.end && k <= DAY / STEP; k++) series[l.group][k]++;
  })));
  return {
    students, vehicles, faculty, series, houses: D.buildings, roadLines: D.roads, campusRings: D.campus, flowList: D.flows,
    places: D.places, stops: D.stops, quarter: D.quarter, o: faculty.findIndex((f) => f.key === 'O'),
  };
}

// where run r of a vehicle is at time t; it waits at the ends of its line
function ride(v, r, t, out) {
  const run = v.runs[r], n = run.length / 2;
  if (v.tm) {
    const tau = t - run[1], m = v.tm;
    for (let k = 2; k < m.length; k += 2) {
      if (tau <= m[k + 1]) { along(v.line, m[k - 2] + (m[k] - m[k - 2]) * Math.max(0, (tau - m[k - 1]) / (m[k + 1] - m[k - 1] || 1)), out); return; }
    }
    along(v.line, m[m.length - 2], out);
    return;
  }
  for (let k = 1; k < n; k++) {
    const dep = run[2 * k - 1], arr = run[2 * k];
    if (t <= dep) { along(v.line, v.stops[k - 1], out); return; }
    if (t < arr) { along(v.line, v.stops[k - 1] + (v.stops[k] - v.stops[k - 1]) * (t - dep) / (arr - dep), out); return; }
  }
  along(v.line, v.stops[n - 1], out);
}

export function createCommuters(view, { onFrame, still }) {
  const [base, top] = view.querySelectorAll('canvas');
  const ct = top.getContext('2d');
  const shown = MODES.map(() => true);
  const eye = { x: 0, y: 0, k: 0.1, az: 0, el: 1 };
  let D = null, city = null, W = 0, H = 0, R = 1, raf = 0, last = 0, stale = true, on = false, playing = !still, t = (still ? 7.75 : 7.5) * 3600, speed = 240, preset = 'local', anim = null;
  const fonts = getComputedStyle(document.documentElement);
  const mono = fonts.getPropertyValue('--f-mono'), px = fonts.getPropertyValue('--f-px');

  const frame = (name) => {
    const [x0, y0, x1, y1, az, el] = VIEWS[name];
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: Math.min(W / (x1 - x0), H / (y1 - y0)), az, el };
  };

  // bus stops: a small red square each, so that they aren't taken for people
  function drawStops(c) {
    if (eye.k < 0.05) return;
    const a = Math.max(3, Math.min(8, 2.4 + eye.k * 5)), at = [];
    D.stops.forEach(([, x, y]) => { if (city.point(x, y, 2, q) && q.s > 0.3) at.push([q.x, q.y, a * Math.min(1.25, Math.max(0.5, q.s))]); });
    c.fillStyle = MAP; at.forEach(([x, y, d]) => c.fillRect(x - d / 2 - 1, y - d / 2 - 1, d + 2, d + 2));
    c.fillStyle = STOP; at.forEach(([x, y, d]) => c.fillRect(x - d / 2, y - d / 2, d, d));
  }
  // everyone inside a faculty building, as a column on its roof that grows with them
  function drawColumn(c, f, i, n) {
    if (!n || eye.k < 0.05 || !city.place(f.x, city.tops[i], f.y, q)) return;
    const { x, y, s } = q, r = Math.max(3, 7 * eye.k * s), e = r * Math.sin(eye.el);
    if (!city.place(f.x, city.tops[i] + 4 + n * 0.16, f.y, q)) return;
    const main = i === D.o, ink = main ? '242,138,0' : RED;
    c.beginPath(); c.ellipse(x, y, r, e, 0, 0, Math.PI); c.lineTo(q.x - r, q.y); c.ellipse(q.x, q.y, r, e, 0, Math.PI, 2 * Math.PI, true); c.closePath();
    c.fillStyle = `rgba(${ink},.42)`; c.fill();
    c.beginPath(); c.ellipse(q.x, q.y, r, e, 0, 0, 7);
    c.fillStyle = `rgba(${ink},.85)`; c.fill();
  }

  const p = { x: 0, y: 0 }, q = { x: 0, y: 0, s: 1 };
  function draw() {
    const c = ct, load = new Map(), inside = new Array(D.faculty.length).fill(0), count = MODES.map(() => 0), dots = MODES.map(() => []), waits = MODES.map(() => []);
    let home = 0, uni = 0, coming = 0, came = 0;     // the last two: on the way to Building O, and arrived there since midnight
    for (const s of D.students) {
      let at = 0, leg = null;                       // 0 home, 1 university
      for (const trip of s.trips) {
        if (t < trip.dep) break;
        if (t < trip.end) { leg = trip.legs.find((l) => t < l.end); if (s.b === D.o && !trip.out) coming++; break; }
        if (s.b === D.o && !trip.out) came++;
        at = trip.out ? 0 : 1;
      }
      if (!leg) { if (at) { uni++; inside[s.b]++; } else home++; continue; }
      count[leg.group]++;
      if (!shown[leg.group]) continue;
      if (leg.veh >= 0) { const key = leg.veh * 1000 + leg.run; load.set(key, (load.get(key) || 0) + 1); continue; }
      const f = leg.end > leg.start ? (t - leg.start) / (leg.end - leg.start) : 0;
      along(leg.line, leg.line.len * (leg.back ? 1 - f : f), p);
      if (city.point(p.x, p.y, 1.5, q) && q.x > -8 && q.y > -8 && q.x < W + 8 && q.y < H + 8) (leg.mode > 5 ? waits : dots)[leg.group].push(q.x, q.y, Math.min(1.35, Math.max(0.45, q.s)));
    }

    c.setTransform(R, 0, 0, R, 0, 0);
    c.clearRect(0, 0, W, H);
    drawStops(c);
    const r = eye.k > 0.5 ? 4 : eye.k > 0.06 ? 2.6 : 2.2;
    MODES.forEach(([, colour], g) => {
      const ring = (list, size, rim = 0) => { c.beginPath(); for (let i = 0; i < list.length; i += 3) { const a = size * list[i + 2] + rim; c.moveTo(list[i] + a, list[i + 1]); c.arc(list[i], list[i + 1], a, 0, 7); } };
      if (waits[g].length) { ring(waits[g], r * 0.8); c.fillStyle = MAP; c.fill(); c.lineWidth = 1.2; c.strokeStyle = colour; c.stroke(); }
      if (dots[g].length) { ring(dots[g], r, 1); c.fillStyle = MAP; c.fill(); ring(dots[g], r); c.fillStyle = colour; c.fill(); }
    });
    D.faculty.forEach((f, i) => drawColumn(c, f, i, inside[i]));
    // the riders travel as one badge: the line and how many are on board
    c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = `700 11px ${mono}`;
    [...load].forEach(([key, n]) => {
      const v = D.vehicles[Math.floor(key / 1000)];
      ride(v, key % 1000, t, p);
      if (!city.point(p.x, p.y, 3, q) || q.s < 0.3) return;
      const { x, y } = q;
      if (x < -40 || y < -20 || x > W + 40 || y > H + 20) return;
      const a = c.measureText(v.label).width + 8, b = c.measureText(n).width + 8, l = Math.round(x - (a + b) / 2), m = Math.round(y - 8);
      c.fillStyle = MAP; c.fillRect(l - 1, m - 1, a + b + 2, 18);
      c.fillStyle = MODES[v.group][1]; c.fillRect(l, m, a, 16);
      c.fillStyle = '#0e0e0e'; c.fillText(v.label, l + 4, m + 8.5);
      c.fillStyle = `rgb(${FG})`; c.fillRect(l + a, m, b, 16);
      c.fillStyle = '#0e0e0e'; c.fillText(n, l + a + 4, m + 8.5);
    });
    drawLabels(c, inside, coming);
    onFrame({ t, count, home, uni, o: inside[D.o], coming, came, playing });
  }

  function drawLabels(c, inside, coming) {
    const taken = [], o = D.faculty[D.o], at = (x, y, up) => city.point(x, y, up, q) && q.s > 0.3;
    c.textBaseline = 'middle'; c.textAlign = 'left'; c.lineJoin = 'round';
    const put = (text, x, y, font, colour) => {
      c.font = font;
      const w = c.measureText(text).width;
      if (x < 4 || y < 10 || x + w > W - 4 || y > H - 10 || taken.some((q) => x < q[0] + q[2] + 6 && x + w + 6 > q[0] && Math.abs(y - q[1]) < 15)) return;
      taken.push([x, y, w]);
      c.lineWidth = 4; c.strokeStyle = 'rgba(21,21,21,.85)'; c.strokeText(text, x, y);
      c.fillStyle = colour; c.fillText(text, x, y);
    };
    if (city.place(o.x, city.tops[D.o], o.y, q)) {
      c.font = `700 11px ${mono}`;
      const wide = eye.k > 0.05 ? c.measureText(`${coming} ${tr('ARRIVING')} · ${inside[D.o]} ${tr('INSIDE')}`).width : 0;
      const x = Math.min(q.x + 12 * eye.k * q.s + 10, Math.max(q.x - wide / 2, W - 6 - wide)), low = x < q.x + 10 ? 26 : 0, y = q.y + low;
      put(tr('BUILDING O'), x, y - 8, `700 12px ${mono}`, ORANGE);
      if (eye.k > 0.05) put(`${coming} ${tr('ARRIVING')} · ${inside[D.o]} ${tr('INSIDE')}`, x, y + 7, `700 11px ${mono}`, `rgb(${FG})`);
    }
    if (eye.k > 0.4) D.faculty.forEach((f, i) => { if (i !== D.o && city.place(f.x, city.tops[i], f.y, q)) put(`${{ AUD: tr('AUDITORIUM'), LIB: tr('LIBRARY') }[f.key] || f.key} ${inside[i] || ''}`, q.x + 8 * eye.k * q.s + 6, q.y, `700 11px ${mono}`, `rgb(${FG})`); });
    if (eye.k > 0.05 && at(D.quarter[0], D.quarter[1] - D.quarter[2] * 0.62, 0)) put('EGYETEMVÁROS', q.x - 40, q.y, `10px ${px}`, `rgb(${QUARTER})`);
    D.places.forEach(([name, x, y, n, kind]) => {
      if (name === 'Egyetemváros') return;
      const far = kind === 'town' || kind === 'village';
      if ((far ? eye.k > 0.06 : eye.k < 0.05) || !at(x, y, 0)) return;
      if (far) { c.fillStyle = `rgba(${FG},.6)`; c.fillRect(q.x - 1.5, q.y - 1.5, 3, 3); }
      put((kind === 'hub' ? tr(name) : name).replace(/ \(.*\)$/, '').toUpperCase() + (far ? ' ' + n : ''), q.x + 6, q.y, `10px ${px}`, `rgba(${FG},${kind === 'hub' ? .95 : .7})`);
    });
    if (eye.k > 0.9) D.stops.forEach(([name, x, y]) => { if (at(x, y, 2) && q.s > 0.55) put(name.toUpperCase(), q.x + 9, q.y, `9px ${px}`, `rgba(${FG},.7)`); });
  }

  function tick(now) {
    raf = 0;
    if (!on || !city || !W) return;
    // a phone draws every other frame
    if (light && playing && !stale && !anim && now - last < 30) { ask(); return; }
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (playing) { t += dt * speed; if (t > 23.5 * 3600) t = 5 * 3600; }   // the night is empty: on to the next morning
    if (anim) {
      const f = Math.min(1, (now - anim.at) / 900), e = f * f * (3 - 2 * f), to = frame(anim.to);
      // zoom evenly to the eye, and keep the far end of the way in step with it
      eye.k = anim.k * (to.k / anim.k) ** e;
      const w = Math.abs(to.k - anim.k) < 1e-9 ? e : (1 / eye.k - 1 / anim.k) / (1 / to.k - 1 / anim.k);
      eye.x = anim.x + (to.x - anim.x) * w; eye.y = anim.y + (to.y - anim.y) * w;
      eye.az = anim.az + (to.az - anim.az) * e; eye.el = anim.el + (to.el - anim.el) * e;
      stale = true;
      if (f === 1) anim = null;
    }
    if (stale) { stale = false; city.look(eye); city.draw(); }
    draw();
    if (playing || anim) ask();
  }
  function ask() { if (!raf) raf = requestAnimationFrame(tick); }

  function resize() {
    const w = view.clientWidth, h = view.clientHeight;
    R = Math.min(light ? 1.5 : 2, window.devicePixelRatio || 1);
    if (!w || !h || !city) return;
    const first = !W || preset;
    W = w; H = h;
    top.width = Math.round(W * R); top.height = Math.round(H * R);
    city.resize(W, H, R);
    if (first && !anim) Object.assign(eye, frame(preset || 'local'));
    stale = true; ask();
  }
  new ResizeObserver(() => { if (on) resize(); }).observe(view);

  const zoom = (f, sx = W / 2, sy = H / 2) => {
    if (!W || !city) return;
    // what is under the cursor stays there
    const [x, y] = city.under(sx, sy, eye), k = Math.min(4, Math.max(frame('region').k * 0.8, eye.k * f)), g = eye.k / k;
    eye.x = x + (eye.x - x) * g; eye.y = y + (eye.y - y) * g; eye.k = k;
    preset = null; anim = null; stale = true; ask();
  };

  return {
    ready: Promise.all(['', '-ground'].map((n) => fetch(`assets/commuters${n}.json`).then((r) => { if (!r.ok) throw new Error(`commuters${n}.json ${r.status}`); return r.json(); })))
      .then(([d, ground]) => {
        D = unpack(d); city = createScene(base, D, ground);
        base.addEventListener('webglcontextrestored', () => { stale = true; ask(); });
        if (on) resize();
        return D.series;
      }),
    // off screen nothing is drawn, and a phone gets the memory of the two canvases back
    setActive(v) {
      if (v === on) return;
      on = v;
      if (on) { last = performance.now(); resize(); } else if (light && city) { top.width = top.height = 1; city.release(); }
    },
    play(v) { playing = v; last = performance.now(); ask(); },
    setTime(v) { t = Math.max(0, Math.min(DAY - 60, v)); ask(); },
    setSpeed(v) { speed = v; },
    toggle(g) { shown[g] = !shown[g]; ask(); return shown[g]; },
    go(name) { if (still || !W) { preset = name; resize(); return; } preset = name; eye.az = Math.atan2(Math.sin(eye.az), Math.cos(eye.az)); anim = { ...eye, to: name, at: performance.now() }; ask(); },
    pan(dx, dy) {
      const s = Math.sin(eye.az), c = Math.cos(eye.az), a = -dx / eye.k, b = dy / eye.k / Math.max(0.35, Math.sin(eye.el)), lim = 40000;
      eye.x = Math.max(-lim, Math.min(lim, eye.x + a * c + b * s)); eye.y = Math.max(-lim, Math.min(lim, eye.y - a * s + b * c));
      preset = null; anim = null; stale = true; ask();
    },
    // round the middle of the view, and steeper or flatter
    turn(dx, dy) { eye.az += dx * 0.006; eye.el = Math.max(0.2, Math.min(1.52, eye.el + dy * 0.005)); preset = null; anim = null; stale = true; ask(); },
    zoom,
    get time() { return t; },
    get playing() { return playing; },
  };
}
