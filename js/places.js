// The big globe at the end of the page: every project's place, each marker a link back to its project.
// Places, numbers, names and colours are read from the project covers (.p-where), so they are kept in one spot only.
// A plain canvas of large pixels, redrawn only when it moves: no WebGL.

// land and water, one bit per 1° x 1°, from the north-west corner (Natural Earth, public domain)
const LAND = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//8ACf///wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA////h//////7eAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/7//5////////wAAAAAAAAAB4egAAAAPwAAAAAAAAAAAAAAAAAAAAAAAAAAA///8Af//////+AAAAB//wAAAAAAAAAAD8AAAAAAAAAAAAAAAAAAAAAAAAMHzn//4////////4AAAAA/8AAAAAAAAAAAAD4AAAAAAAAAAAAAAAAAAAAAAEcAAgP/Af///////+AAAAAPDAAAAAAAAAAAAA4AAAAAAAAAAAAAAAAAAAAAD/DC8///AH///////4AAAAAAAAAAAAAB4AAAAD/+AAAAAAAAAAAAAAAAAAAAAH/wcz/8AAAf/////8AAAAAAAAAAAAD4AAAB////AAAB/gAAAAAAAAAAAAAAGA4AAQPYAAAH/////8AAAAAAAAAAAAeAAAAP///+AAAAAAAAAAAAAAAAAAAAP8AYe+f/gAAD/////4AAAAAAAAAAAA4ACAH/////+DwAGAAAAAAAAAAAAAAAf/+4+Q//4AAD/////wAAAAAAAAAAADwAHl3///////4APwAAAAAP//////////////////////////////////////////////////////////+AAAf/wAACAH//B8f//8AB////+wAAAAAAD/gAAAAAfv/////////////8AAAAAB///+H//H//n+Bwf+AA3////AAAAAAB//4AAQA+fv///////////////n8f///////////////////////////////+AAAP/+xAIZAAAAAAAAAAAAAAAAAB///////////////////////////////4AAAB3AAAAwAAAAAAAAAAAAAAAAABH//////////////////////////////wAACDwAAABgAAAAAAAAAAAAAAAAA8P//////////////////////////////gDgD8AAAAAAAAAAAAAAAAAAAAAAAAgPf///////////zw//gAP/wAAP8AAAB/4/+f//////////////////////+AAA////////////DAA/gAH/gAADAAAAP/z/////////////////////////+AAH///////////8AwgHAAD/AAAAAAAA//H/////////////////////////+AAP///////////wAA/AAAB/AAAAAAAB/+H//////////////////////jP+AAAH//z////////wAA/wAAAOAAAAAAAB//H/////////////////////+A/4AAAA/zAD///////gAA/4wAAAAAAAAAAB//g////////////////////++DgAAAAADwAAf//////4AA/94AAAAAAAAAYA5+C///////////////////4AAHAAAAAADIAAP//////8AAf/8AAAAAAAAA8AA+i///////////////////wAAfgAAAAAMAAAH///////wCf/+AAAAAAAAA8AO8H///////////////////AAA/gAAAABwAAAD///////+A///AAAAAAAAAcAPwH//////////////////+AAA/AAAAAAAAAAAf///////x///wAAAAAAAHOAGz///////////////////+AAA/AAAAAAAAAABP///////x///8AAAAAAAPHA//////////////////////6AA8AAAAAAAAAAAH///////5///8AAAAAAAPPz//////////////////////+AA4AAAAAAAAAAAD///////////8AAAAAAAIPn//////////////////////6AAwAAAAAAAAAAAD///////////kAAAAAAAAYf//////////////////////7AAAAAAAAAAAAAAB/////////+MPAAAAAAAAC///////////////////////7AAAAAAAAAAAAAAAf/////////wfgAAAAAAAf///////////////////////yAAAAAAAAAAAAAAAP/////////gDgAAAAAAAH///////////////////////iAAAAAAAAAAAAAAAP/////////xAAAAAAAAAD//////P/x//////////////CAAAAAAAAAAAAAAAP/////////+AAAAAAAAAB/////Hf/B/////////////+AAAAAAAAAAAAAAAAP////////8wAAAAAAAAAB//H/+AP+H/////////////8CAAAAAAAAAAAAAAAP////////wAAAAAAAAAH7/jz/8AD+H/////////////4HgAAAAAAAAAAAAAAf////////gAAAAAAAAAH/4Fw/8AB/B////////////+APAAAAAAAAAAAAAAAP////////gAAAAAAAAAH/4Acf8PB/g////////////8AIAAAAAAAAAAAAAAAP///////8AAAAAAAAAAH/gMHfP///x///////////v4AMAAAAAAAAAAAAAAAP///////8AAAAAAAAAAH/AMCOP///g//////////+ZwAMAAAAAAAAAAAAAAAH///////4AAAAAAAAAAH/AACHP///g//////////8BwAYAAAAAAAAAAAAAAAH///////wAAAAAAAAAAH+AAYGH///w//////////+w4A4AAAAAAAAAAAAAAAD///////wAAAAAAAAAAAgf+AABt//////////////g8D4AAAAAAAAAAAAAAAB///////wAAAAAAAAAAAh/+AAAA//////////////A4f4AAAAAAAAAAAAAAAA///////gAAAAAAAAAAB//+AAAA//////////////Ah+AAAAAAAAAAAAAAAAAP/////+AAAAAAAAAAAD//+AAAB//////////////gDwAAAAAAAAAAAAAAAAAH/////8AAAAAAAAAAAH///4OAB//////////////gDAAAAAAAAAAAAAAAAAAH/////4AAAAAAAAAAAP///8P4z//////////////wCAAAAAAAAAAAAAAAAAACf////4AAAAAAAAAAAP////v////////////////gAAAAAAAAAAAAAAAAAAABf//zgYAAAAAAAAAAAP/////////P///////////wAAAAAAAAAAAAAAAAAAAAv//AAYAAAAAAAAAAAf/////////n///////////wAAAAAAAAAAAAAAAAAAAB3/+AAcAAAAAAAAAAB///////9//j///////////gAAAAAAAAAAAAAAAAAAAAb/+AAMAAAAAAAAAAD///////8//wH//////////AAAAAAAAAAAAAAAAAAAAAJ/+AAEAAAAAAAAAAH///////+f/8D//////////AAAAAAAAAAAAAAAAAAAAAM/8AAAAAAAAAAAAAH///////+f/84Af///////8QAAAAAAAAAAAAAAAAAAAAAf8AAAAAAAAAAAAAP////////P//+AP///////4wAAAAAAAAAAAAAAAAAAAAAP8AAuAAAAAAAAAAf////////H///AH///////ggAAAAAAAAAAAAAAAAAAAAAH+AYBgAAAAAAAAAf////////n//+AD//4P//cAAAAAAAAAAAAAAAAAAAAAAAP+B4A4AAAAAAAAAf////////j//+AAf/4P/+AAAAAAAAAAAAAAAAgAAAAAAAH/B4ABwAAAAAAAAP////////h//8AAf/gH/8YAAAAAAAAAAAAAAAAAAAAAAAD/nwAj5AAAAAAAAP////////x//4AAf/AD/8QAQAAAAAAAAAAAAAAAAAAAAAAf/wAAAAAAAAAAAP////////4//gAAf+AD/+AAwAAAAAAAAAAAAAAAAAAAAAAH/wAAAAAAAAAAAf////////4f+AAAf8AD//AAwAAAAAAAAAAAAAAAAAAAAAAAH/AAAAAAAAAAAf////////8f8AAAPwAAP/gAwAAAAAAAAAAAAAAAAAAAAAAAD/gAAAAAAAAAAf////////+fgAAAPwAAP/gAwAAAAAAAAAAAAAAAAAAAAAAAA/gAAAAAAAAAAf/////////eAAAAHwAAP/gAcAAAAAAAAAAAAAAAAAAAAAAAAHgAAAAAAAAAAf/////////wAAAAHwAAM/gAGAAAAAAAAAAAAAAAAAAAAAAAADABYAAAAAAAAP/////////gIAAADwAAMfgALAAAAAAAAAAAAAAAAAAAAAAAADgP/KAAAAAAAH//////////4AAADwAAIPABOAAAAAAAAAAAAAAAAAAAAAAAAAyPf+AAAAAAAD//////////4AAADoAAMEAAEAAAAAAAAAAAAAAAAAAAAAAAAAd///AAAAAAAB//////////wAAABIAAMAAAHAAAAAAAAAAAAAAAAAAAAAAAAAE///gAAAAAAB//////////wAAAAMAAGAAALgAAAAAAAAAAAAAAAAAAAAAAAAA///wAAAAAAAf/////////gAAAAMAADAAMDAAAAAAAAAAAAAAAAAAAAAAAAAAf///gAAAAAAP/B///////gAAAAAABDgAOAAAAAAAAAAAAAAAAAAAAAAAAAAAf///wAAAAAACAA///////AAAAAAAAxwA8AAAAAAAAAAAAAAAAAAAAAAAAAAAf///4AAAAAAAAAD/////+AAAAAAAAZwB8AAAAAAAAAAAAAAAAAAAAAAAAAAA////4AAAAAAAAAD/////8AAAAAAAAMwH8AAAAAAAAAAAAAAAAAAAAAAAAAAB////8AAAAAAAAAD/////4AAAAAAAAHQf8AAAAAAAAAAAAAAAAAAAAAAAAAAD////8AAAAAAAAAH/////gAAAAAAAAHwf88QAAAAAAAAAAAAAAAAAAAAAAAAH/////AAAAAAAAAH/////gAAAAAAAADwf8ASgAAAAAAAAAAAAAAAAAAAAAAAH/////4AAAAAAAAH/////AAAAAAAAAB4P5wBwAAAAAAAAAAAAAAAAAAAAAAAH/////+AAAAAAAAD////+AAAAAAAAAB+P5wA74AAAAAAAAAAAAAAAAAAAAAAH//////4AAAAAAAB////8AAAAAAAAAA8AxQqf/AAAAAAAAAAAAAAAAAAAAAAH//////8AAAAAAAA////8AAAAAAAAAAcAAIAH/wIAAAAAAAAAAAAAAAAAAAAH///////gAAAAAAA////4AAAAAAAAAAMAAAAA/xwAAAAAAAAAAAAAAAAAAAAH///////gAAAAAAA////4AAAAAAAAAADgAAAI/8BAAAAAAAAAAAAAAAAAAAAD///////gAAAAAAAf///8AAAAAAAAAAB/AAAA/4AAAAAAAAAAAAAAAAAAAAAB///////gAAAAAAAf///4AAAAAAAAAAAA+xgAPMAAAAAAAAAAAAAAAAAAAAAA///////gAAAAAAAf///8AAAAAAAAAAAABCAAAHACAAAAAAAAAAAAAAAAAAAA///////AAAAAAAAP///8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf/////+AAAAAAAAP///+AAAAAAAAAAAAAACgCAAAAAAAAAAAAAAAAAAAAAAAf/////8AAAAAAAAf///+AQAAAAAAAAAAAAB+CAAAAAAAAAAAAAAAAAAAAAAAP/////4AAAAAAAAf///+AwAAAAAAAAAAAAD8HAAAAAAAAAAAAAAAAAAAAAAAP/////4AAAAAAAA////+AwAAAAAAAAAAAB38DgAAAAAAAAAAAAAAAAAAAAAAH/////4AAAAAAAA////+DwAAAAAAAAAAAD/+HgAAAAAAAAAAAAAAAAAAAAAAB/////4AAAAAAAA////8PwAAAAAAAAAAAD//HwAAAABAAAAAAAAAAAAAAAAAAf////4AAAAAAAA////wPwAAAAAAAAAAAP//3wAAAAAAAAAAAAAAAAAAAAAAAf////wAAAAAAAA////gPgAAAAAAAAAAAP///wAAAAAAAAAAAAAAAAAAAAAAAP////wAAAAAAAAf//+APgAAAAAAAAAAAf///8AAAAAAAAAAAAAAAAAAAAAAAP////wAAAAAAAAf//+APgAAAAAAAAAAD////+AAIAAAAAAAAAAAAAAAAAAAAP////gAAAAAAAAP//+AfAAAAAAAAAAAf////+AAEAAAAAAAAAAAAAAAAAAAAP////AAAAAAAAAP///AfAAAAAAAAAAA//////gAAAAAAAAAAAAAAAAAAAAAAf///4AAAAAAAAAP///APAAAAAAAAAAA//////gAAAAAAAAAAAAAAAAAAAAAAf///gAAAAAAAAAH//+AOAAAAAAAAAAB//////wAAAAAAAAAAAAAAAAAAAAAAf///AAAAAAAAAAH//4AEAAAAAAAAAAA//////4AAAAAAAAAAAAAAAAAAAAAAf//+AAAAAAAAAAH//4AAAAAAAAAAAAB//////4AAAAAAAAAAAAAAAAAAAAAAf///AAAAAAAAAAH//4AAAAAAAAAAAAA//////4AAAAAAAAAAAAAAAAAAAAAAf//+AAAAAAAAAAD//wAAAAAAAAAAAAA//////8AAAAAAAAAAAAAAAAAAAAAAf//8AAAAAAAAAAB//gAAAAAAAAAAAAAf/////4AAAAAAAAAAAAAAAAAAAAAA///8AAAAAAAAAAB//gAAAAAAAAAAAAAf/////4AAAAAAAAAAAAAAAAAAAAAA///wAAAAAAAAAAA//AAAAAAAAAAAAAAf/////4AAAAAAAAAAAAAAAAAAAAAA///wAAAAAAAAAAA/+AAAAAAAAAAAAAAP/AP//wAAAAAAAAAAAAAAAAAAAAAA///gAAAAAAAAAAA/4AAAAAAAAAAAAAAf8AH//wAAAAAAAAAAAAAAAAAAAAAA///AAAAAAAAAAAAYAAAAAAAAAAAAAAAeAAF//gAAAAAAAAAAAAAAAAAAAAAB//4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB//AAABAAAAAAAAAAAAAAAAAAB//4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/AAAAgAAAAAAAAAAAAAAAAAD//4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/AAAAQAAAAAAAAAAAAAAAAAD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABYAAAAcAAAAAAAAAAAAAAAAAB/8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AAAAAAAAAAAAAAAAAD/8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYAAAAAAAAAAAAAAAAAD/gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAcAAADQAAAAAAAAAAAAAAAAAD/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAcAAAHAAAAAAAAAAAAAAAAAAB/gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAOAAAAAAAAAAAAAAAAAAD/gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AAAAAAAAAAAAAAAAAAH+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB4AAAAAAAAAAAAAAAAAAH+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAAAAAAAAAAAAAAAAH/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8AAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH4BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AAAAAAAAAAAAAAAAAAH4AAAAAA7/PgBj/gAAAAAAAAAAAAAAAAAAAAAAAAHgAAAAAAAAAAAAAAAAAC//0AAB//////////gAAAAAAAAAAAAAAAAAAAAAAABgAAAAAAAAAAAAAAAAB////8A////////////gAAAAAAAAAAAAAAAAAAAAAAz8AAAAAAAAAAAAAAAGH////4D/////////////8AAAAAAAAAAAAAAAAAAAAEf8AAAAAAAAAAAc/kB//////4//////////////+gAAAAAAAAAAAAAAAAAAAH9+AAAAAAAAb+///////////x////////////////wAAAAAAAAAAAAAAHAAAA5+AAAAAAAB/////////////v////////////////wAAAAAAAAABAAAB///Hv/+AAAAAAAP/////////////////////////////+AAAAAAAAAACW/sAf/////+AAAAAAA//////////////////////////////4AAAAAAAAX////////////wAAAAAAH//////////////////////////////gAAAAAAAf////////////wAAAAAA////////////////////////////////gAAAAAD/////////////8AAAAAAP////////////////////////////////wAAAAAA/////////////AAAAD8A/////////////////////////////////4AAAADwB////////////wQAAH+AB///////////////////////////////+AAAAAAAA////////////wAHA/gAH///////////////////////////////+AAAAAAAf//////////////AAAA/////////////////////////////////+AAAAAAAP//////////////8D////////////////////////////////////8AAAB////////////////////////////////////////////////////////8AAA/+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

const RAD = Math.PI / 180;
const HOME = { lon: 13, lat: 27 };   // every project faces the visitor from here
// where each number stands, seen from its place: they fan out, because three of the places are a few pixels apart
const FAN = { studio5: [-76, -50], studio4: [-72, 26], cameroon: [66, 34], garden: [76, -46], helsinki: [8, -64], torxa: [84, 16] };
const SEA = [[31, 33, 38], [21, 22, 26]], LINE = [[48, 51, 58], [32, 34, 39]], EARTH = [[214, 210, 200], [128, 125, 118]];   // lit, in shade
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// GRID 808 has no place on Earth: a small structure of pixels hangs in space beside the planet. It stays where it is
// while the planet turns, so it can always be clicked
const CRAFT = ['..#...#..', '..#...#..', '#########', '..#.o.#..', '..#ooo#..', '..#.o.#..', '#########', '..#...#..', '..#...#..'];
function craft(s) {
  const c = s.pin.querySelector('canvas').getContext('2d');
  CRAFT.forEach((row, y) => [...row].forEach((v, x) => {
    if (v === '.') return;
    c.fillStyle = v === 'o' ? '#d6d2c8' : s.acc;
    c.fillRect(x, y, 1, 1);
  }));
}

export function initPlaces(root, { reduced, finePointer }) {
  const stage = root.querySelector('.places__stage'), canvas = stage.querySelector('canvas');
  const svg = stage.querySelector('svg'), list = root.querySelector('.places__list');
  const ctx = canvas.getContext('2d');
  const bits = Uint8Array.from(atob(LAND), (c) => c.charCodeAt(0));

  const spots = [...document.querySelectorAll('.project')].map((sec) => {
    const where = sec.querySelector('.p-where');
    const s = {
      id: sec.id, name: sec.dataset.name, num: sec.dataset.chapter, place: where.querySelector('.p-where__name').textContent,
      acc: getComputedStyle(sec).getPropertyValue('--acc').trim(), placed: where.dataset.lat !== undefined,
      lat: +where.dataset.lat, lon: +where.dataset.lon, off: where.dataset.off !== undefined, fan: FAN[sec.id] || [70, -40],
    };
    s.rgb = [1, 3, 5].map((i) => parseInt(s.acc.slice(i, i + 2), 16));
    const link = (cls, html) => {
      const a = document.createElement('a');
      a.href = `#${s.id}`; a.className = cls; a.style.setProperty('--acc', s.acc); a.innerHTML = html;
      return a;
    };
    const li = document.createElement('li');
    s.row = link('places__row', `<b class="px">${s.num}</b><span class="places__name">${s.name}</span><span class="places__place px">${s.place}</span>`);
    li.append(s.row); list.append(li);
    if (s.placed || s.off) {
      s.pin = link(`places__pin px${s.off ? ' is-off' : s.fan[0] < 0 ? ' is-left' : ''}`, `${s.off ? '<canvas class="places__craft" width="9" height="9"></canvas>' : ''}<b>${s.num}</b><span>${s.name}</span>`);
      s.pin.setAttribute('aria-label', `${s.name}, ${s.place}`);
      stage.append(s.pin);
      s.line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      s.line.style.stroke = s.acc;
      svg.append(s.line);
      if (s.off) craft(s);
      const light = (on) => () => {
        s.pin.classList.toggle('is-on', on); s.row.classList.toggle('is-on', on); s.line.classList.toggle('is-on', on);
      };
      [s.pin, s.row].forEach((el) => {
        ['pointerenter', 'focus'].forEach((t) => el.addEventListener(t, light(true)));
        ['pointerleave', 'blur'].forEach((t) => el.addEventListener(t, light(false)));
      });
      if (s.off) return s;
      // from the list, a place on the far side turns to the front
      const face = () => { if (!s.front) glide(s.lon, clamp(s.lat * 0.6, -35, 35)); };
      s.row.addEventListener('focus', face);
      if (finePointer) s.row.addEventListener('pointerenter', face);
    }
    return s;
  });
  const pins = spots.filter((s) => s.placed);

  /* ---- the picture ---- */
  let N = 0, cell = 1, image, disc = [], discTilt = null, size = 0;
  let lon = reduced ? HOME.lon : HOME.lon - 200, lat = HOME.lat, dirty = true;

  const layout = () => {
    const w = stage.clientWidth;
    if (!w || w === size) return;
    size = w;
    cell = w < 520 ? 3 : w < 760 ? 4 : 5;   // whole screen pixels keep the grid even
    N = Math.floor(w / cell / 2) * 2;
    canvas.width = canvas.height = N;
    canvas.style.width = canvas.style.height = `${N * cell}px`;
    image = ctx.createImageData(N, N);
    discTilt = null; dirty = true;
  };

  // latitude and longitude under every pixel; only a change of tilt asks for a new round
  const measure = () => {
    if (discTilt === lat) return;
    discTilt = lat;
    const R = N / 2, st = Math.sin(lat * RAD), ct = Math.cos(lat * RAD);
    disc = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = (x + 0.5 - R) / R, v = (R - y - 0.5) / R, d = u * u + v * v;
      if (d > 1) continue;
      const w = Math.sqrt(1 - d), light = w * 0.6 - u * 0.55 + v * 0.45;
      disc.push((y * N + x) * 4, Math.asin(clamp(v * ct + w * st, -1, 1)) / RAD, Math.atan2(u, w * ct - v * st) / RAD + 540,
        light < 0.02 || (light < 0.16 && (x + y) % 2 === 0) ? 1 : 0);
    }
  };

  const project = (s) => {
    const a = s.lat * RAD, l = (s.lon - lon) * RAD, t = lat * RAD;
    return {
      x: Math.cos(a) * Math.sin(l),
      y: Math.sin(a) * Math.cos(t) - Math.cos(a) * Math.cos(l) * Math.sin(t),
      z: Math.sin(a) * Math.sin(t) + Math.cos(a) * Math.cos(l) * Math.cos(t),
    };
  };

  const draw = () => {
    measure();
    const px = image.data, turn = ((lon % 360) + 360) % 360;
    for (let i = 0; i < disc.length; i += 4) {
      const at = disc[i], la = disc[i + 1], lo = (disc[i + 2] + turn) % 360, dark = disc[i + 3];
      const k = Math.min(179, Math.floor(90 - la)) * 360 + Math.floor(lo);
      const c = (bits[k >> 3] >> (7 - (k & 7))) & 1 ? EARTH
        : (Math.abs(la) < 75 && lo % 30 < 0.9) || (la + 90) % 30 < 0.9 ? LINE : SEA;
      px[at] = c[dark][0]; px[at + 1] = c[dark][1]; px[at + 2] = c[dark][2]; px[at + 3] = 255;
    }
    const R = N / 2, scale = clamp(size / 430, 0.86, 1.5);
    const put = (x, y, c) => { if (x < 0 || y < 0 || x >= N || y >= N) return; const i = (y * N + x) * 4; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255; };
    pins.forEach((s) => { const p = project(s); s.front = p.z > 0.1; s.gx = Math.floor(R + p.x * R); s.gy = Math.floor(R - p.y * R); });
    // dark edges first, so neighbours don't rub each other out
    pins.forEach((s) => { if (s.front) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) put(s.gx + x, s.gy + y, [14, 14, 14]); });
    pins.forEach((s) => { if (s.front) put(s.gx, s.gy, s.rgb); });
    ctx.putImageData(image, 0, 0);
    const edge = (size - N * cell) / 2;
    pins.forEach((s) => {
      const x = edge + (s.gx + 0.5) * cell, y = edge + (s.gy + 0.5) * cell;
      const ex = x + s.fan[0] * scale, ey = y + s.fan[1] * scale;
      s.pin.classList.toggle('is-back', !s.front); s.line.classList.toggle('is-back', !s.front);
      s.pin.style.transform = `translate(${ex.toFixed(1)}px, ${ey.toFixed(1)}px)`;
      s.line.setAttribute('x1', x); s.line.setAttribute('y1', y); s.line.setAttribute('x2', ex); s.line.setAttribute('y2', ey);
    });
  };

  /* ---- turning ---- */
  let drag = null, vx = 0, vy = 0, tween = null, raf = 0, seen = false, last = 0, arrived = reduced;
  const wake = () => { if (seen && !raf) { last = 0; raf = requestAnimationFrame(loop); } };
  const glide = (toLon, toLat, ms = 900, from = null) => {
    vx = vy = 0;
    const a = from === null ? lon : from;
    const d = from === null ? ((toLon - a + 540) % 360 + 360) % 360 - 180 : toLon - a;
    if (reduced) { lon = toLon; lat = toLat; dirty = true; } else tween = { a, d, b: lat, e: toLat - lat, t: 0, ms };
    wake();
  };
  function loop(now) {
    const dt = last ? Math.min(50, now - last) : 16;
    last = now;
    if (tween) {
      tween.t += dt;
      const k = Math.min(1, tween.t / tween.ms), e = 1 - Math.pow(1 - k, 3);
      lon = tween.a + tween.d * e; lat = tween.b + tween.e * e; dirty = true;
      if (k === 1) tween = null;
    } else if (!drag && (Math.abs(vx) > 0.002 || Math.abs(vy) > 0.002)) {
      lon += vx * dt; lat = clamp(lat + vy * dt, -60, 60); dirty = true;
      const f = Math.pow(0.995, dt); vx *= f; vy *= f;
    }
    if (dirty) { dirty = false; draw(); }
    const moving = tween || drag || Math.abs(vx) > 0.002 || Math.abs(vy) > 0.002;
    raf = seen && moving ? requestAnimationFrame(loop) : 0;
  }

  // up and down stays with the page on touch screens (touch-action: pan-y); a sideways swipe turns the globe
  stage.addEventListener('pointerdown', (e) => {
    if (e.button || !e.isPrimary || e.target.closest('a')) return;
    tween = null; vx = vy = 0;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, far: 0, wait: e.pointerType === 'touch' };
    stage.setPointerCapture(e.pointerId); stage.classList.add('is-dragging'); wake();
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, dt = Math.max(1, e.timeStamp - drag.t), k = 115 / size;
    if (drag.wait) {   // a finger that sets off up or down is scrolling: the globe holds still
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) return;
      drag.wait = false;
    }
    drag.far += Math.abs(dx) + Math.abs(dy);
    lon -= dx * k; lat = clamp(lat + dy * k, -60, 60);
    vx = vx * 0.5 - (dx * k / dt) * 0.5; vy = vy * 0.5 + (dy * k / dt) * 0.5;
    drag.x = e.clientX; drag.y = e.clientY; drag.t = e.timeStamp;
    dirty = true; wake();
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const still = reduced || e.type === 'pointercancel' || e.timeStamp - drag.t > 80, tap = e.type === 'pointerup' && drag.far < 8;
    drag = null; stage.classList.remove('is-dragging');
    if (still || tap) vx = vy = 0;
    if (!tap) { wake(); return; }
    // a click on the coloured point itself counts as a click on its number
    const r = canvas.getBoundingClientRect();
    const near = pins.filter((s) => s.front)
      .map((s) => ({ s, d: Math.hypot(r.left + (s.gx + 0.5) * cell - e.clientX, r.top + (s.gy + 0.5) * cell - e.clientY) }))
      .sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 16) near.s.pin.click();
  };
  ['pointerup', 'pointercancel'].forEach((t) => stage.addEventListener(t, release));
  stage.addEventListener('dragstart', (e) => e.preventDefault());
  canvas.addEventListener('keydown', (e) => {
    const to = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, 15], ArrowDown: [0, -15] }[e.key];
    if (!to) return;
    e.preventDefault();
    glide(lon + to[0], clamp(lat + to[1], -60, 60), 350);
  });

  new ResizeObserver(() => { layout(); if (N) { draw(); dirty = false; } }).observe(stage);
  new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    if (!seen) { cancelAnimationFrame(raf); raf = 0; return; }
    if (!arrived && e.intersectionRatio > 0.3) { arrived = true; glide(HOME.lon, HOME.lat, 2200, lon); }
    wake();
  }, { threshold: [0, 0.35] }).observe(stage);
}
