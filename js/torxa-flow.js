// TORXA: unpacks the baked wax simulation (assets/torxa/flow.bin, made by tools/torxa_bake.mjs) and turns any moment
// of it into a surface. The file holds one 15 s loop as 160 small volumes, and the seven paths of the wax.
export const CELL = 7.2, LOW = 143, NX = 16, NY = 80, FRAMES = 160; // mm; 16 x 80 x 16 cells around the glass
export const PATH = 256, STEPS = [2000, 20, 20, 20];                 // points in a path; precision of angle, height, radii
const SIZE = NX * NY * NX;

/* ---------- what the packer and the player share ---------- */
export const BASIS = new Float32Array(256);
for (let k = 0; k < 16; k++) for (let i = 0; i < 16; i++) BASIS[k * 16 + i] = Math.sqrt((k ? 2 : 1) / 16) * Math.cos((Math.PI * (i + 0.5) * k) / 16);
const waves = (o) => (o >> 12) + ((o >> 8) & 15) + ((o >> 4) & 15) + (o & 15);
export const weight = (o) => 1 + 0.06 * waves(o);
// slow changes first, so that the empty rest of a block costs nothing
export const scan = () => Uint16Array.from([...Array(65536).keys()].sort((a, b) => waves(a) - waves(b) || a - b));
const probs = (n) => new Uint16Array(n).fill(2048);
// whole numbers of any size: how many digits, then the digits
export function codeInt(rc, p, at, v) {
  if (!rc.bit(p, at, v ? 1 : 0)) return 0;
  const neg = rc.bit(p, at + 1, v < 0 ? 1 : 0), m = Math.abs(v || 0);
  let n = 0;
  while (rc.bit(p, at + 2 + n, m >> (n + 1) ? 1 : 0)) n++;
  let r = 1;
  for (let i = n - 1; i >= 0; i--) r = r * 2 + rc.bit(p, at + 20 + (i === n - 1 ? n : 0), (m >> i) & 1);
  return neg ? -r : r;
}
export function models() {
  const sig = probs(61 * 9), mag = probs(61 * 16), sign = probs(1);
  return {
    end: probs(40), path: probs(160), last: 0,
    // `near` remembers how busy the coefficients just before were
    coef(rc, o, near, v) {
      const w = waves(o), busy = Math.min(8, near >> 2);
      this.last = 0;
      if (!rc.bit(sig, w * 9 + busy, v ? 1 : 0)) return near - ((near + 3) >> 2);
      const neg = rc.bit(sign, 0, v < 0 ? 1 : 0);
      sign[0] = 2048;
      const m = Math.abs(v || 0), at = (busy >> 1) * 16;
      let n = 1;
      while (n < 15 && rc.bit(mag, at + n, m > n ? 1 : 0)) n++;
      if (n === 15) n += Math.abs(codeInt(rc, this.end, 0, m - 15));
      this.last = neg ? -n : n;
      return near - ((near + 3) >> 2) + Math.min(10, 7 + n);
    },
  };
}

/* ---------- unpacking, one block at a time so the page never waits for it ---------- */
function reader(data) {
  let at = 1, code = 0, range = 0xffffffff;
  for (let i = 0; i < 4; i++) code = ((code << 8) | data[at++]) >>> 0;
  return {
    bit(p, i) {
      const bound = (range >>> 12) * p[i];
      let b = 0;
      if (code < bound) { range = bound; p[i] += (4096 - p[i]) >> 5; } else { code = (code - bound) >>> 0; range = (range - bound) >>> 0; p[i] -= p[i] >> 5; b = 1; }
      while (range < 0x1000000) { range = (range * 256) >>> 0; code = ((code << 8) | (data[at++] || 0)) >>> 0; }
      return b;
    },
  };
}
export function unpack(buf) {
  const strength = new Float32Array(buf, 0, 1)[0], rc = reader(new Uint8Array(buf, 4)), ctx = models(), order = scan();
  const volumes = new Uint8Array(FRAMES * SIZE), paths = [];
  const b = new Float32Array(65536), line = new Float32Array(16), total = (FRAMES / 16) * (NY / 16);
  let done = 0;
  function block() {
    const t = Math.floor(done / (NY / 16)) * 16, part = done % (NY / 16);
    b.fill(0);
    const end = codeInt(rc, ctx.end, 0) * 64;
    for (let n = 0, near = 0; n < end; n++) {
      const o = order[n];
      near = ctx.coef(rc, o, near);
      if (ctx.last) b[o] = ctx.last * strength * weight(o);
    }
    for (const s of [4096, 256, 16, 1]) for (let base = 0; base < 65536; base += s * 16) for (let o = base; o < base + s; o++) {
      let any = false;
      for (let k = 0; k < 16; k++) { const v = b[o + k * s]; line[k] = v; if (v) any = true; }
      if (!any) continue;
      for (let i = 0; i < 16; i++) b[o + i * s] = 0;
      for (let k = 0; k < 16; k++) { const v = line[k]; if (v) for (let i = 0; i < 16; i++) b[o + i * s] += BASIS[k * 16 + i] * v; }
    }
    for (let f = 0, o = 0; f < 16; f++) for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) for (let l = 0; l < 16; l++, o++) volumes[(t + f) * SIZE + (i * NY + part * 16 + j) * NX + l] = Math.max(0, Math.min(255, b[o] * 255 + 0.5));
  }
  return {
    volumes, paths,
    // works for about `ms`; true once everything is there
    step(ms) {
      const t0 = performance.now();
      while (done < total && performance.now() - t0 < ms) { block(); done++; }
      if (done < total) return false;
      if (!paths.length) for (let c = 0; c < 28; c++) {
        const path = new Float32Array(PATH + 1);
        for (let i = 0, a = 0, d = 0; i <= PATH; i++) { d += codeInt(rc, ctx.path, (c & 3) * 40); a += d; path[i] = a / STEPS[c & 3]; }
        paths.push(path);
      }
      return true;
    },
  };
}

// weights of a smooth curve through four neighbours, and of its slope
function cubic(u, w, d) {
  const u2 = u * u, u3 = u2 * u;
  w[0] = (-u + 2 * u2 - u3) / 2; w[1] = (2 - 5 * u2 + 3 * u3) / 2; w[2] = (u + 4 * u2 - 3 * u3) / 2; w[3] = (u3 - u2) / 2;
  d[0] = (-1 + 4 * u - 3 * u2) / 2; d[1] = (-10 * u + 9 * u2) / 2; d[2] = (1 + 8 * u - 9 * u2) / 2; d[3] = (3 * u2 - 2 * u) / 2;
}

/* ---------- the surface at one moment: one point in every cell the surface passes through ---------- */
export const MAX_POINTS = 4000;
export function createSurface(volumes) {
  const F = new Float32Array(SIZE), cell = new Int16Array(SIZE);
  const position = new Float32Array(MAX_POINTS * 3), normal = new Float32Array(MAX_POINTS * 3), index = new Uint16Array(MAX_POINTS * 6);
  const DI = NY * NX, DJ = NX, corner = [0, 1, DJ, DJ + 1, DI, DI + 1, DI + DJ, DI + DJ + 1];
  const wx = new Float64Array(4), wy = new Float64Array(4), wz = new Float64Array(4), dx = new Float64Array(4), dy = new Float64Array(4), dz = new Float64Array(4);
  const edges = [];
  for (let a = 0; a < 8; a++) for (const d of [1, 2, 4]) if (!(a & d)) edges.push([a, a | d]);
  const out = { position, normal, index, points: 0, count: 0 };
  // t runs from 0 to 1 over the loop; four neighbouring moments are blended, so the wax never steps
  out.at = (t) => {
    const x = (((t % 1) + 1) % 1) * FRAMES, f = Math.floor(x), u = x - f, u2 = u * u, u3 = u2 * u;
    const w0 = (-u + 2 * u2 - u3) / 510, w1 = (2 - 5 * u2 + 3 * u3) / 510, w2 = (u + 4 * u2 - 3 * u3) / 510, w3 = (u3 - u2) / 510;
    const at = (k) => ((f + k + FRAMES) % FRAMES) * SIZE, a = at(-1), b = at(0), c = at(1), d = at(2);
    for (let o = 0; o < SIZE; o++) F[o] = volumes[a + o] * w0 + volumes[b + o] * w1 + volumes[c + o] * w2 + volumes[d + o] * w3 - 0.5;
    let n = 0, m = 0;
    for (let i = 0; i < NX - 1; i++) for (let j = 0; j < NY - 1; j++) for (let l = 0; l < NX - 1; l++) {
      const o = i * DI + j * DJ + l;
      let inside = 0;
      for (let k = 0; k < 8; k++) if (F[o + corner[k]] > 0) inside |= 1 << k;
      if (!inside || inside === 255 || n >= MAX_POINTS) { cell[o] = -1; continue; }
      let px = 0, py = 0, pz = 0, hits = 0;
      for (const [p, q] of edges) {
        if (((inside >> p) & 1) === ((inside >> q) & 1)) continue;
        const fp = F[o + corner[p]], s = fp / (fp - F[o + corner[q]]), g = q - p;
        px += (p >> 2) + (g === 4 ? s : 0);
        py += ((p >> 1) & 1) + (g === 2 ? s : 0);
        pz += (p & 1) + (g === 1 ? s : 0);
        hits++;
      }
      px /= hits; py /= hits; pz /= hits;
      // twice: read the volume smoothly at the point, and step along its slope onto the surface
      let gx = 0, gy = 0, gz = 0, g = 1;
      for (let pass = 0; pass < 2; pass++) {
        cubic(px, wx, dx); cubic(py, wy, dy); cubic(pz, wz, dz);
        let here = 0;
        gx = gy = gz = 0;
        for (let p = 0; p < 4; p++) {
          const oi = Math.max(0, Math.min(NX - 1, i + p - 1)) * DI;
          let v = 0, vy = 0, vz = 0;
          for (let q = 0; q < 4; q++) {
            const oj = oi + Math.max(0, Math.min(NY - 1, j + q - 1)) * DJ;
            const a0 = F[oj + (l ? l - 1 : 0)], a1 = F[oj + l], a2 = F[oj + l + 1], a3 = F[oj + (l < NX - 2 ? l + 2 : l + 1)];
            const row = a0 * wz[0] + a1 * wz[1] + a2 * wz[2] + a3 * wz[3];
            v += row * wy[q];
            vy += row * dy[q];
            vz += (a0 * dz[0] + a1 * dz[1] + a2 * dz[2] + a3 * dz[3]) * wy[q];
          }
          here += v * wx[p]; gx += v * dx[p]; gy += vy * wx[p]; gz += vz * wx[p];
        }
        g = Math.hypot(gx, gy, gz) || 1;
        if (pass) break;
        const push = -Math.max(-0.4 * g, Math.min(0.4 * g, here)) / (g * g);
        px = Math.max(-0.4, Math.min(1.4, px + gx * push));
        py = Math.max(-0.4, Math.min(1.4, py + gy * push));
        pz = Math.max(-0.4, Math.min(1.4, pz + gz * push));
      }
      let X = (i + px - 7.5) * CELL, Z = (l + pz - 7.5) * CELL;
      const r = Math.hypot(X, Z), k = r > 49 ? 49 / r : 1; // the wax stays inside the glass
      position[n * 3] = X * k;
      position[n * 3 + 1] = Math.max(173, LOW + (j + py) * CELL);
      position[n * 3 + 2] = Z * k;
      normal[n * 3] = -gx / g; normal[n * 3 + 1] = -gy / g; normal[n * 3 + 2] = -gz / g;
      cell[o] = n++;
    }
    const quad = (p, q, r, s, flip) => {
      if (p < 0 || q < 0 || r < 0 || s < 0 || m > index.length - 6) return;
      index[m++] = p; index[m++] = flip ? q : r; index[m++] = flip ? r : q;
      index[m++] = p; index[m++] = flip ? r : s; index[m++] = flip ? s : r;
    };
    for (let i = 1; i < NX - 1; i++) for (let j = 1; j < NY - 1; j++) for (let l = 1; l < NX - 1; l++) {
      const o = i * DI + j * DJ + l, s = F[o] > 0;
      if (s !== F[o + DI] > 0) quad(cell[o], cell[o - DJ], cell[o - DJ - 1], cell[o - 1], s);
      if (s !== F[o + DJ] > 0) quad(cell[o], cell[o - 1], cell[o - DI - 1], cell[o - DI], s);
      if (s !== F[o + 1] > 0) quad(cell[o], cell[o - DI], cell[o - DI - DJ], cell[o - DJ], s);
    }
    out.points = n;
    out.count = m;
    return out;
  };
  return out;
}
