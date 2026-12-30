// The small pixel globes on the project covers. Each reads its place from data-lat / data-lon of its .p-where:
// it turns until the place faces the visitor, then the marker blinks. With data-off (GRID 808) the marker
// hangs in space beside a smaller, turning planet. Without a place it keeps turning, unmarked.
// Plain 36 x 36 canvases, drawn only while on screen: no WebGL, no pictures to load.

// land and water, one bit per 2° x 2°, from the north-west corner (Natural Earth, public domain)
const LAND = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8Af/AAAAAAAAAAAAAAAAAAAAAAAA//////+AAAAADAADgAAAAAAAAAAAAM/+////wAA/AAAAAA8AAAAAAAAAAA8Er4f///4AAYAAAEAAPAAAAAAAAAAAPivwAf//wAAAAADgAf/4AHAAAAAAAH8338AP//gAAAAAMBD///8DAAAAH/gf////4P//wAAH8AfH///////wAf///////////////34Ngj///////wMP///////////////gANAAgAAAAAAAAF////////////////////////////+AP/////4A8B4AAAH5/////////////Af/////gHgA4AAAP5///////////PwAHgH///gH0AAAAAH5/////////+CMAADAD///4D+AAAAGCx/////////8A8AAAAB////n/gAAAODj/////////4A4AAAAAf///v/wAAAbv///////////AwAAAAAP/////wAAAD////////////AAAAAAAH////8YAAAD///////////9AAAAAAAD////8IAAAB///////////5AAAAAAAD////+AAAAB//5fP//////wAAAAAAAD////gAAAAPxvwPP//////jgAAAAAAD////AAAAAPib//n/////+CAAAAAAAD///+AAAAAfADf/n////+MCAAAAAAAB///8AAAAAOORf/n/////mOAAAAAAAA///8AAAAAH+AA///////G8AAAAAAAAf//wAAAAAP/gB///////hAAAAAAAAAP//gAAAAAf/7////////gAAAAAAAAAP/gwAAAAAf////f/////gAAAAAAAAAF+AQAAAAB///+/n/////AAAAAAAAAAC+AAAAAAD/////0H////AAAAAAAAAAAeAQAAAAD////f/D///8gAAAAAAAAAAfGEAAAAD////v/B/z/QAAAAAAAAAAAPMBgAAAD////v+A/B+gAAAAAAAAAAAD8AAAAAD////34AeB/AgAAAAAAAAAAAPAAAAAH////3wAcAfggAAAAAAAAAAADAAAAAD////+AAcAfgwAAAAAAAAAAABBwAAAD////9wAMAXAYAAAAAAAAAAAA//AAAB/////gAKAQAYAAAAAAAAAAAAH/gAAA/////gACAIAIAAAAAAAAAAAAH/8AAAeH///AAAAsGAAAAAAAAAAAAAH/+AAAAB//+AAAA8OAAAAAAAAAAAAAP/+AAAAB//8AAAAc+AAAAAAAAAAAAAP//gAAAD//4AAAAMehgAAAAAAAAAAAP//8AAAB//wAAAAGdg+AAAAAAAAAAAf///AAAA//wAAAACAQPkAAAAAAAAAAP///gAAA//wAAAAB4AHwAAAAAAAAAAH///AAAA//wAAAAADoDYAAAAAAAAAAH///AAAAf/wAAAAAAAAAAAAAAAAAAAD//+AAAA//wgAAAAABxAAAAAAAAAAAD//+AAAA//xgAAAAAPxgAAAAAAAAAAA//+AAAA//zgAAAAAf/gAAAAAAAAAAAf/8AAAA//DgAAAAAf/wAAAAAAAAAAAf/8AAAAf/DAAAAAD//4AAAAAAAAAAAf/4AAAAf/DAAAAAH//8AAAAAAAAAAAf/AAAAAf+CAAAAAH//8AAAAAAAAAAA//AAAAAP8AAAAAAH//+AAAAAAAAAAA/+AAAAAP8AAAAAAH//+AAAAAAAAAAA/+AAAAAH4AAAAAAD//+AAAAAAAAAAA/8AAAAAHwAAAAAADwf8AAAAAAAAAAA/wAAAAAAAAAAAAACAH4AAAAAAAAAAB/wAAAAAAAAAAAAAAAD4AEAAAAAAAAB/AAAAAAAAAAAAAAAAAAAGAAAAAAAAB+AAAAAAAAAAAAAAAAAQAMAAAAAAAAB8AAAAAAAAAAAAAAAAAQAYAAAAAAAAB4AAAAAAAAAAAAAAAAAAAwAAAAAAAAD4AAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AAAAAAAAAAAAAAAAAAAAAAAAAAAADwAAAAAAAAAAAAAAAAAAAAAAAAAAAABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAAAAAAAA+AA/////AAAAAAAAAAAAuAAAAAAACP/+H//////gAAAAAAAAAC/AAAAO/////8////////AAAAAAAH8D/AAAD///////////////gAAAH/+f//+AAAH//////////////8AAAv//////AAAP///////////////8AAI//////8ABw////////////////4AAAf//////3AD////////////////4AAJ////////f//////////////////gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

const N = 36, RAD = Math.PI / 180;
const FRAME = 1000 / 14;     // a low frame rate suits the pixels
const TURN = 2600;           // ms of spin before the place is reached
const bits = Uint8Array.from(atob(LAND), (c) => c.charCodeAt(0));
const isLand = (lat, lon) => {
  const x = Math.floor((((lon + 180) % 360) + 360) % 360 / 2);
  const i = Math.min(89, Math.floor((90 - lat) / 2)) * 180 + x;
  return (bits[i >> 3] >> (7 - (i & 7))) & 1;
};
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const SEA = [[24, 25, 28], [14, 14, 16]], EARTH = [[214, 210, 200], [128, 125, 118]];   // lit, in shade
const RING = [[0, -3], [0, 3], [-3, 0], [3, 0], [-2, -2], [2, -2], [-2, 2], [2, 2]];

function createGlobe(where, reduced) {
  const canvas = where.querySelector('canvas');
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(N, N);
  const placed = where.dataset.lat !== undefined, off = where.dataset.off !== undefined;
  const R = off ? 13 : N / 2, cy = off ? N - R : R;   // the planet makes room at the top right
  const lat = placed ? +where.dataset.lat : 0, lon = placed ? +where.dataset.lon : 20;
  // tilted towards the place, but never so far that the continents become hard to recognise
  const tilt = (placed ? Math.max(-35, Math.min(35, lat * 0.6)) : 18) * RAD;
  const accent = rgb(getComputedStyle(where).getPropertyValue('--acc').trim());

  // every pixel of the disc: its latitude, its longitude from the middle, and whether it lies in shade
  const disc = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5 - R) / (R - 0.5), v = (cy - y - 0.5) / (R - 0.5), d = u * u + v * v;
    if (d > 1) continue;
    const w = Math.sqrt(1 - d);
    const light = w * 0.6 - u * 0.55 + v * 0.45;
    disc.push({
      at: (y * N + x) * 4,
      lat: Math.asin(v * Math.cos(tilt) + w * Math.sin(tilt)) / RAD,
      lon: Math.atan2(u, w * Math.cos(tilt) - v * Math.sin(tilt)) / RAD,
      dark: light < 0.02 || (light < 0.22 && (x + y) % 2 === 0) ? 1 : 0,   // the edge of the shade is dithered
    });
  }
  // the place ends up on the middle meridian
  const px = Math.floor(R), py = Math.floor(R - Math.sin(lat * RAD - tilt) * (R - 0.5));
  const dot = (x, y, c) => {
    if (x < 0 || y < 0 || x >= N || y >= N) return;
    const i = (y * N + x) * 4;
    image.data[i] = c[0]; image.data[i + 1] = c[1]; image.data[i + 2] = c[2]; image.data[i + 3] = 255;
  };

  let last = '';
  const draw = (turn, step) => {     // step: -1 no marker, 0 marker, 1 marker with its ring
    const key = `${turn.toFixed(1)} ${step}`;
    if (key === last) return;
    last = key;
    for (const p of disc) {
      const c = (isLand(p.lat, p.lon + turn) ? EARTH : SEA)[p.dark];
      image.data[p.at] = c[0]; image.data[p.at + 1] = c[1]; image.data[p.at + 2] = c[2]; image.data[p.at + 3] = 255;
    }
    if (off) {
      for (let y = 0; y < 13; y++) for (let x = 23; x < 36; x++) image.data[(y * N + x) * 4 + 3] = 0;
      for (let y = 4; y <= 8; y++) for (let x = 27; x <= 31; x++) dot(x, y, SEA[1]);
      for (let y = 5; y <= 7; y++) for (let x = 28; x <= 30; x++) dot(x, y, accent);
      if (step === 1) [[0, -5], [0, 5], [-5, 0], [5, 0], [-4, -4], [4, -4], [-4, 4], [4, 4]].forEach(([x, y]) => dot(29 + x, 6 + y, accent));
    } else if (step >= 0) {
      for (let y = -2; y <= 1; y++) for (let x = -2; x <= 1; x++) dot(px + x, py + y, SEA[1]);
      for (let y = -1; y <= 0; y++) for (let x = -1; x <= 0; x++) dot(px + x, py + y, accent);
      if (step) RING.forEach(([x, y]) => dot(px + x, py + y, accent));
    }
    ctx.putImageData(image, 0, 0);
  };

  let start = 0;
  return {
    leave() { start = 0; },
    tick(now) {
      if (reduced) { draw(lon, placed ? 0 : -1); return; }
      if (!start) {
        // the cover unfolds with the scroll; the turn waits until the globe can be seen
        if (parseFloat(where.style.opacity || 1) < 0.3) { draw(lon - 300, -1); return; }
        start = now;
      }
      const t = now - start;
      if (!placed) { draw(lon - 300 + t * 0.03, off ? (Math.floor(t / 600) + 1) % 2 : -1); return; }
      const k = Math.min(1, t / TURN);
      draw(lon - 300 * Math.pow(1 - k, 3), k < 1 ? -1 : Math.floor((t - TURN) / 600) % 2 ? 0 : 1);
    },
  };
}

export function initGlobes(reduced) {
  const seen = new Set();
  let raf = 0, last = 0;
  const loop = (now) => {
    raf = seen.size ? requestAnimationFrame(loop) : 0;
    if (now - last < FRAME) return;
    last = now;
    seen.forEach((g) => g.tick(now));
  };
  const globes = new Map([...document.querySelectorAll('.p-where')].map((el) => [el, createGlobe(el, reduced)]));
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    const g = globes.get(e.target);
    if (e.isIntersecting) seen.add(g); else { seen.delete(g); g.leave(); }
    if (seen.size && !raf) raf = requestAnimationFrame(loop);
  }));
  globes.forEach((g, el) => io.observe(el));
}
