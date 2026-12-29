// The commuter simulation of Design Studio V: 3,754 students of the university over one day in Veszprém.
// The simulation itself runs in the Veszprem_Commuters project; tools/commuter_data.py packs its result into
// assets/commuters.json and this file replays it. Units are metres from Building O, north up, and seconds after midnight.
import { light } from './device.js';

const DAY = 86400, STEP = 300;
// what moves on the map: walking, bike, city bus, coach and train, car
export const MODES = [['Walking', '#d8b25a'], ['Bike', '#4a86d8'], ['City bus', '#ec4f1c'], ['Coach and train', '#2f9e6e'], ['Car', '#b565a7']];
const GROUP = [0, 1, 2, 3, 3, 4];      // the simulation's walk, bike, bus, coach, train, car
// local: Building O in the middle, with the streets around it. The map opens on it
const VIEWS = { local: [-230, -230, 230, 230], campus: [-420, -230, 760, 560], city: [-1500, -900, 2700, 3850], region: [-36000, -23500, 40500, 28500] };
const FG = '241,239,234', ORANGE = '#f28a00', MAP = '#151515', QUARTER = '182,215,194', STOP = '#ff3238';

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
    group: GROUP[v.m], label: v.m === 2 ? v.n : v.m === 3 ? 'COACH' : 'TRAIN', line: polyline(v.p), stops: v.s, tm: v.tm,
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

  const tiles = new Map(), T = 1000;
  D.buildings.forEach((b) => {
    const key = Math.floor(b[0] / T) + ',' + Math.floor(b[1] / T);
    if (!tiles.has(key)) tiles.set(key, { x: Math.floor(b[0] / T) * T, y: Math.floor(b[1] / T) * T, path: new Path2D() });
    trace(tiles.get(key).path, b, true);
  });
  const roads = new Path2D(), campus = new Path2D();
  D.roads.forEach((r) => trace(roads, r));
  D.campus.forEach((r) => trace(campus, r, true));
  const faculty = D.faculty.map((f) => { const path = new Path2D(); trace(path, f.p, true); return { key: f.k, x: f.c[0], y: f.c[1], path }; });
  // the streets by how many students use them
  const flows = [10, 50, 200, 600, Infinity].map(() => new Path2D());
  for (let i = 0; i < D.flows.length; i += 5) {
    const n = D.flows[i + 4], p = flows[n < 10 ? 0 : n < 50 ? 1 : n < 200 ? 2 : n < 600 ? 3 : 4];
    p.moveTo(D.flows[i], D.flows[i + 1]); p.lineTo(D.flows[i + 2], D.flows[i + 3]);
  }

  // how many are on the way at every fifth minute, by mode
  const series = MODES.map(() => new Uint16Array(DAY / STEP + 1));
  students.forEach((s) => s.trips.forEach((t) => t.legs.forEach((l) => {
    for (let k = Math.ceil(l.start / STEP); k * STEP < l.end && k <= DAY / STEP; k++) series[l.group][k]++;
  })));
  return { students, vehicles, tiles, T, roads, campus, faculty, flows, series, places: D.places, stops: D.stops, quarter: D.quarter, o: faculty.findIndex((f) => f.key === 'O') };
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
  const cb = base.getContext('2d', { alpha: false }), ct = top.getContext('2d');
  const shown = MODES.map(() => true);
  const eye = { x: 0, y: 0, k: 0.1 };
  let D = null, W = 0, H = 0, R = 1, raf = 0, last = 0, stale = true, on = false, playing = !still, t = (still ? 7.75 : 7.5) * 3600, speed = 240, preset = 'local', anim = null;
  const fonts = getComputedStyle(document.documentElement);
  const mono = fonts.getPropertyValue('--f-mono'), px = fonts.getPropertyValue('--f-px');

  const X = (x) => (x - eye.x) * eye.k + W / 2, Y = (y) => H / 2 - (y - eye.y) * eye.k;
  const frame = (name) => {
    const [x0, y0, x1, y1] = VIEWS[name];
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: Math.min(W / (x1 - x0), H / (y1 - y0)) };
  };

  function drawBase() {
    const c = cb, k = eye.k, u = 1 / k;
    c.setTransform(R, 0, 0, R, 0, 0);
    c.fillStyle = MAP; c.fillRect(0, 0, W, H);
    c.setTransform(k * R, 0, 0, -k * R, (W / 2 - eye.x * k) * R, (H / 2 + eye.y * k) * R);
    // Egyetemváros, the quarter round the university: its ground and its houses are a little greener
    const quarter = new Path2D(), [qx, qy, qr] = D.quarter;
    quarter.arc(qx, qy, qr, 0, 7);
    c.fillStyle = `rgba(${QUARTER},.12)`; c.fill(quarter);
    // the upper and the lower campus in red
    c.fillStyle = 'rgba(211,22,28,.38)'; c.fill(D.campus);
    if (k > 0.05) {
      c.fillStyle = '#2c2b2a';
      const x0 = eye.x - W / 2 * u - 400, x1 = eye.x + W / 2 * u + 400, y0 = eye.y - H / 2 * u - 400, y1 = eye.y + H / 2 * u + 400;
      D.tiles.forEach((b) => { if (b.x + D.T > x0 && b.x < x1 && b.y + D.T > y0 && b.y < y1) c.fill(b.path); });
      c.save(); c.clip(quarter); c.fillStyle = '#46574c';
      D.tiles.forEach((b) => { if (Math.abs(b.x + D.T / 2 - qx) < qr + D.T && Math.abs(b.y + D.T / 2 - qy) < qr + D.T) c.fill(b.path); });
      c.restore();
    }
    c.lineCap = c.lineJoin = 'round';
    c.lineWidth = (k > 0.5 ? 1.4 : 0.7) * u; c.strokeStyle = '#3a3937'; c.stroke(D.roads);
    [[0.6, .16], [1, .24], [1.8, .32], [3, .4], [4.6, .5]].forEach(([w, a], i) => {
      c.lineWidth = w * (k > 0.5 ? 1.5 : 1) * u; c.strokeStyle = `rgba(${FG},${a})`; c.stroke(D.flows[i]);
    });
    D.faculty.forEach((f, i) => { c.fillStyle = i === D.o ? ORANGE : '#8d8984'; c.fill(f.path); });
    c.lineWidth = (k > 0.5 ? 2 : 1.4) * u; c.strokeStyle = STOP; c.stroke(D.campus);
    // bus stops: a small red square each, so that they aren't taken for people
    if (k > 0.05) {
      const a = Math.max(3, Math.min(7, 2.4 + k * 5)) * u, b = a + 2 * u;
      c.fillStyle = MAP; D.stops.forEach(([, x, y]) => c.fillRect(x - b / 2, y - b / 2, b, b));
      c.fillStyle = STOP; D.stops.forEach(([, x, y]) => c.fillRect(x - a / 2, y - a / 2, a, a));
    }
  }

  const p = { x: 0, y: 0 };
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
      const x = X(p.x), y = Y(p.y);
      if (x > -8 && y > -8 && x < W + 8 && y < H + 8) (leg.mode > 5 ? waits : dots)[leg.group].push(x, y);
    }

    c.setTransform(R, 0, 0, R, 0, 0);
    c.clearRect(0, 0, W, H);
    // everyone inside a faculty building, as a ring that grows with them
    D.faculty.forEach((f, i) => {
      if (!inside[i]) return;
      const r = 2 + Math.sqrt(inside[i]) * Math.min(1.7, Math.max(0.35, eye.k * 2));
      c.beginPath(); c.arc(X(f.x), Y(f.y), r, 0, 7);
      c.fillStyle = i === D.o ? 'rgba(242,138,0,.24)' : `rgba(${FG},.12)`; c.fill();
      c.lineWidth = 1; c.strokeStyle = i === D.o ? ORANGE : `rgba(${FG},.55)`; c.stroke();
    });
    const r = eye.k > 0.5 ? 4 : eye.k > 0.06 ? 2.6 : 2.2;
    MODES.forEach(([, colour], g) => {
      const ring = (list, size) => { c.beginPath(); for (let i = 0; i < list.length; i += 2) { c.moveTo(list[i] + size, list[i + 1]); c.arc(list[i], list[i + 1], size, 0, 7); } };
      if (waits[g].length) { ring(waits[g], r * 0.8); c.fillStyle = MAP; c.fill(); c.lineWidth = 1.2; c.strokeStyle = colour; c.stroke(); }
      if (dots[g].length) { ring(dots[g], r + 1); c.fillStyle = MAP; c.fill(); ring(dots[g], r); c.fillStyle = colour; c.fill(); }
    });
    // the riders travel as one badge: the line and how many are on board
    c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = `700 11px ${mono}`;
    [...load].forEach(([key, n]) => {
      const v = D.vehicles[Math.floor(key / 1000)];
      ride(v, key % 1000, t, p);
      const x = X(p.x), y = Y(p.y);
      if (x < -40 || y < -20 || x > W + 40 || y > H + 20) return;
      const a = c.measureText(v.label).width + 8, b = c.measureText(n).width + 8, l = Math.round(x - (a + b) / 2), q = Math.round(y - 8);
      c.fillStyle = MAP; c.fillRect(l - 1, q - 1, a + b + 2, 18);
      c.fillStyle = MODES[v.group][1]; c.fillRect(l, q, a, 16);
      c.fillStyle = '#0e0e0e'; c.fillText(v.label, l + 4, q + 8.5);
      c.fillStyle = `rgb(${FG})`; c.fillRect(l + a, q, b, 16);
      c.fillStyle = '#0e0e0e'; c.fillText(n, l + a + 4, q + 8.5);
    });
    drawLabels(c, inside, coming);
    onFrame({ t, count, home, uni, o: inside[D.o], coming, came, playing });
  }

  function drawLabels(c, inside, coming) {
    const taken = [], [bx, by] = [X(D.faculty[D.o].x), Y(D.faculty[D.o].y)];
    c.textBaseline = 'middle'; c.textAlign = 'left'; c.lineJoin = 'round';
    const put = (text, x, y, font, colour) => {
      c.font = font;
      const w = c.measureText(text).width;
      if (x < 4 || y < 10 || x + w > W - 4 || y > H - 10 || taken.some((q) => x < q[0] + q[2] + 6 && x + w + 6 > q[0] && Math.abs(y - q[1]) < 15)) return;
      taken.push([x, y, w]);
      c.lineWidth = 4; c.strokeStyle = 'rgba(21,21,21,.85)'; c.strokeText(text, x, y);
      c.fillStyle = colour; c.fillText(text, x, y);
    };
    put('BUILDING O', bx + 14, by + 13, `700 12px ${mono}`, ORANGE);
    if (eye.k > 0.05) put(`${coming} ARRIVING · ${inside[D.o]} INSIDE`, bx + 14, by + 28, `700 11px ${mono}`, `rgb(${FG})`);
    if (eye.k > 0.05) put('EGYETEMVÁROS', X(D.quarter[0]) - 40, Y(D.quarter[1] - D.quarter[2] * 0.62), `10px ${px}`, `rgb(${QUARTER})`);
    if (eye.k > 0.4) D.faculty.forEach((f, i) => { if (i !== D.o) put(`${{ AUD: 'AUDITORIUM', LIB: 'LIBRARY' }[f.key] || f.key} ${inside[i] || ''}`, X(f.x) + 8, Y(f.y) - 12, `700 11px ${mono}`, `rgb(${FG})`); });
    D.places.forEach(([name, x, y, n, kind]) => {
      if (name === 'Egyetemváros') return;
      const far = kind === 'town' || kind === 'village';
      if (far ? eye.k > 0.06 : eye.k < 0.05) return;
      const sx = X(x), sy = Y(y);
      if (far) { c.fillStyle = `rgba(${FG},.6)`; c.fillRect(sx - 1.5, sy - 1.5, 3, 3); }
      put(name.replace(/ \(.*\)$/, '').toUpperCase() + (far ? ' ' + n : ''), sx + 6, sy, `10px ${px}`, `rgba(${FG},${kind === 'hub' ? .95 : .7})`);
    });
    if (eye.k > 0.9) D.stops.forEach(([name, x, y]) => put(name.toUpperCase(), X(x) + 9, Y(y), `9px ${px}`, `rgba(${FG},.7)`));
  }

  function tick(now) {
    raf = 0;
    if (!on || !D || !W) return;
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
      stale = true;
      if (f === 1) anim = null;
    }
    if (stale) { stale = false; drawBase(); }
    draw();
    if (playing || anim) ask();
  }
  function ask() { if (!raf) raf = requestAnimationFrame(tick); }

  function resize() {
    const w = view.clientWidth, h = view.clientHeight;
    R = Math.min(light ? 1.5 : 2, window.devicePixelRatio || 1);
    if (!w || !h) return;
    const first = !W || preset;
    W = w; H = h;
    [base, top].forEach((c) => { c.width = Math.round(W * R); c.height = Math.round(H * R); });
    if (first && !anim) Object.assign(eye, frame(preset || 'local'));
    stale = true; ask();
  }
  new ResizeObserver(() => { if (on) resize(); }).observe(view);

  const zoom = (f, sx = W / 2, sy = H / 2) => {
    if (!W) return;
    const x = eye.x + (sx - W / 2) / eye.k, y = eye.y - (sy - H / 2) / eye.k;
    eye.k = Math.min(4, Math.max(frame('region').k * 0.8, eye.k * f));
    eye.x = x - (sx - W / 2) / eye.k; eye.y = y + (sy - H / 2) / eye.k;
    preset = null; anim = null; stale = true; ask();
  };

  return {
    ready: fetch('assets/commuters.json').then((r) => { if (!r.ok) throw new Error(`commuters.json ${r.status}`); return r.json(); }).then((d) => { D = unpack(d); if (on) resize(); return D.series; }),
    // off screen nothing is drawn, and a phone gets the memory of the two canvases back
    setActive(v) {
      if (v === on) return;
      on = v;
      if (on) { last = performance.now(); resize(); } else if (light) [base, top].forEach((c) => { c.width = c.height = 1; });
    },
    play(v) { playing = v; last = performance.now(); ask(); },
    setTime(v) { t = Math.max(0, Math.min(DAY - 60, v)); ask(); },
    setSpeed(v) { speed = v; },
    toggle(g) { shown[g] = !shown[g]; ask(); return shown[g]; },
    go(name) { if (still || !W) { preset = name; resize(); return; } preset = name; anim = { ...eye, to: name, at: performance.now() }; ask(); },
    pan(dx, dy) { eye.x -= dx / eye.k; eye.y += dy / eye.k; preset = null; anim = null; stale = true; ask(); },
    zoom,
    get time() { return t; },
    get playing() { return playing; },
  };
}
