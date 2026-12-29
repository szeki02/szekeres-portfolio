// TORXA: make your own sleeve. A port of the slab_* modifier chain (SLEEVE_CONTROLS) in the Houdini file:
// the deforming stages move the vertices of the base mesh, the cutting stages are cut per pixel, and the
// lattice is built as real struts on the outer envelope. Lengths are in millimetres (metres in Houdini).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { light } from './device.js';

/* parameter spec — keys = Houdini parm names; 'mm' values are metres ×1000 in the file */
const ST = [
  {
    id: 'base',
    tog: 'base_on',
    n: '1',
    t: 'Swirls',
    d: 'relief gain + swirl warp',
    P: [
      ['relief_gain', 'relief depth', 0, 5, 0.01, 2.527, '×'],
      ['relief_size', 'swirl size', 2, 150, 1, 48, 'it'],
      ['swirl_twist', 'swirl twist', -180, 180, 1, -61.3, '°'],
      ['swirl_wave_amp', 'swirl wave', 0, 45, 0.1, 13.5, '°'],
      ['swirl_wave_freq', 'wave count', 0.5, 12, 0.01, 2.95, ''],
      ['swirl_wave_phase', 'wave phase', 0, 1, 0.01, 0.01, ''],
      ['flow_amp', 'flow warp', 0, 20, 0.1, 3.47, 'mm'],
      ['flow_freq', 'flow frequency', 2, 80, 0.1, 11.96, '/m'],
      ['flow_seed', 'flow seed', 0, 100, 1, 25, ''],
    ],
  },
  {
    id: 'gaps',
    tog: 'gaps_on',
    n: '1',
    t: 'Gaps + wall',
    d: 'cut straight through the wall',
    P: [
      ['gap_count', 'gap count', 0, 200, 1, 48, ''],
      ['gap_size', 'gap size', 1, 50, 0.1, 3.89, 'mm'],
      ['gap_size_var', 'size variation', 0, 1, 0.01, 0.49, ''],
      ['gap_stretch', 'gap stretch', 0.3, 6, 0.01, 1.13, ''],
      ['gap_angle', 'gap angle', -90, 90, 1, 24.6, '°'],
      ['gap_angle_jit', 'angle jitter', 0, 90, 1, 31.6, '°'],
      ['gap_grooves', 'prefer swirl grooves', 0, 1, 0.01, 0.98, ''],
      ['gap_seed', 'gap seed', 0, 200, 1, 63, ''],
      ['wall_thin', 'wall thinning', -4, 8, 0.05, 0.45, 'mm'],
    ],
  },
  {
    id: 'arms',
    tog: 'arms_on',
    n: '2',
    t: 'Arms',
    d: 'tendrils above the zone start',
    P: [
      ['arms_start', 'zone start', 200, 740, 1, 490, 'mm'],
      ['arms_blend', 'zone blend', 0, 300, 1, 80, 'mm'],
      ['arms_stretch', 'stretch', 0.5, 1.8, 0.01, 0.591, '×'],
      ['arms_spread', 'spread', -0.4, 0.6, 0.005, -0.002, ''],
      ['arms_twist', 'twist', -180, 180, 1, 1.7, '°'],
      ['arms_thick', 'thickness', 0.4, 2, 0.01, 0.887, '×'],
      ['arms_sway', 'sway', 0, 40, 0.1, 7.86, 'mm'],
      ['arms_sway_freq', 'sway frequency', 1, 20, 0.1, 9.94, ''],
      ['arms_var', 'per-arm variation', 0, 1, 0.01, 0, ''],
      ['arms_seed', 'variation seed', 0, 100, 1, 53, ''],
    ],
  },
  {
    id: 'helix',
    tog: 'helix_on',
    n: '3',
    t: 'Helix',
    d: 'torsion up the height',
    P: [
      ['twist_turns', 'twist turns', -2, 2, 0.01, -0.392, ''],
      ['twist_bias', 'twist bias', 0.2, 4, 0.01, 1.198, ''],
      ['taper_top', 'top radius', 0.7, 1.5, 0.01, 1, '×'],
      ['bulge', 'mid bulge', -0.2, 0.3, 0.005, -0.037, ''],
    ],
  },
  {
    id: 'melt',
    tog: 'melt_on',
    n: '4',
    t: 'Melt + drips',
    d: 'smoothed, swollen, sagging',
    P: [
      ['melt_smooth', 'melt smoothing', 0, 30, 1, 13, 'it'],
      ['melt_dilate', 'swell', -3, 6, 0.05, 0.62, 'mm'],
      ['drip_amp', 'drip amplitude', 0, 20, 0.1, 13.98, 'mm'],
      ['drip_freq', 'drip frequency', 5, 120, 0.1, 54.3, ''],
      ['drip_stretch', 'drip vertical stretch', 1, 12, 0.1, 6.16, ''],
      ['drip_seed', 'drip seed', 0, 100, 1, 25, ''],
    ],
  },
  {
    id: 'perf',
    tog: 'perf_on',
    n: '5',
    t: 'Perforation',
    d: 'voronoi cells, struts kept',
    P: [
      ['cell_freq', 'cell frequency', 8, 120, 0.1, 35.8, ''],
      ['strut_w', 'strut half width', 0.5, 10, 0.05, 2.6, 'mm'],
      ['cell_stretch', 'vertical stretch', 0.5, 4, 0.01, 1, ''],
      ['cell_seed', 'cell seed', 0, 100, 1, 60, ''],
    ],
  },
  {
    id: 'louv',
    tog: 'louv_on',
    n: '6',
    t: 'Louvres',
    d: 'fins and spines',
    P: [
      ['fin_count', 'fin count', 4, 150, 1, 68, ''],
      ['fin_w', 'fin half thickness', 0.3, 10, 0.05, 1.8, 'mm'],
      ['spine_count', 'vertical spines', 0, 60, 1, 16, ''],
      ['spine_w', 'spine half width', 0.3, 10, 0.05, 4.48, 'mm'],
      ['fin_tilt', 'fin tilt (spiral)', -3, 3, 0.01, 0, ''],
    ],
  },
  {
    id: 'lat',
    tog: 'lattice_on',
    n: '7',
    t: 'Lattice',
    d: 'skeletal cage',
    P: [
      ['cage_cell', 'cage cell', 5, 30, 0.1, 12, 'mm'],
      ['strut_r', 'strut radius', 0.3, 4, 0.05, 1.1, 'mm'],
    ],
  },
  {
    id: 'reg',
    tog: null,
    n: '·',
    t: 'Region + scale',
    d: 'height band every modifier works in',
    P: [
      ['mask_ymin', 'region bottom', 0, 800, 1, 0, 'mm'],
      ['mask_ymax', 'region top', 0, 800, 1, 800, 'mm'],
      ['mask_falloff', 'region falloff', 0, 300, 1, 0, 'mm'],
      ['radial_scale', 'radial scale', 0.8, 1.3, 0.01, 0.96, '×'],
      ['height_scale', 'height scale', 0.8, 1.2, 0.01, 1, '×'],
    ],
  },
];
const FINAL_ON = { base_on: 1, gaps_on: 1, arms_on: 1, helix_on: 1, melt_on: 0, perf_on: 0, louv_on: 0, lattice_on: 0 };

/* ---- noise (Perlin 3D, onoise-style octaves) ---- */
const PERM = new Uint8Array(512);
{
  const p = [...Array(256).keys()];
  let s = 1337;
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
}
const fd = (t) => t * t * t * (t * (t * 6 - 15) + 10),
  lp = (a, b, t) => a + (b - a) * t;
function gr(h, x, y, z) {
  h &= 15;
  const u = h < 8 ? x : y,
    v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return (h & 1 ? -u : u) + (h & 2 ? -v : v);
}
function pn(x, y, z) {
  const X = Math.floor(x) & 255,
    Y = Math.floor(y) & 255,
    Z = Math.floor(z) & 255;
  x -= Math.floor(x);
  y -= Math.floor(y);
  z -= Math.floor(z);
  const u = fd(x),
    v = fd(y),
    w = fd(z),
    A = PERM[X] + Y,
    AA = PERM[A] + Z,
    AB = PERM[A + 1] + Z,
    B = PERM[X + 1] + Y,
    BA = PERM[B] + Z,
    BB = PERM[B + 1] + Z;
  return lp(
    lp(
      lp(gr(PERM[AA], x, y, z), gr(PERM[BA], x - 1, y, z), u),
      lp(gr(PERM[AB], x, y - 1, z), gr(PERM[BB], x - 1, y - 1, z), u),
      v,
    ),
    lp(
      lp(gr(PERM[AA + 1], x, y, z - 1), gr(PERM[BA + 1], x - 1, y, z - 1), u),
      lp(gr(PERM[AB + 1], x, y - 1, z - 1), gr(PERM[BB + 1], x - 1, y - 1, z - 1), u),
      v,
    ),
    w,
  );
}
const on1 = (x, y, z, o) => {
  let s = 0,
    a = 1,
    f = 1;
  for (let i = 0; i < o; i++) {
    s += pn(x * f, y * f, z * f) * a;
    a *= 0.5;
    f *= 2;
  }
  return s;
};
const on3 = (x, y, z, o) => [on1(x, y, z, o), on1(x + 31.7, y + 17.3, z + 5.9, o), on1(x + 11.1, y + 43.9, z + 27.4, o)];
const rnd = (s) => {
  const x = Math.sin(s * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const ss1 = (a, b, v) => {
  if (b <= a) return v < a ? 0 : 1;
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function createMaker(root, stage, { reduced, finePointer, loadModel, floorRing, ramp, strutShader }) {
  const view = root.querySelector('.tx-maker__view'),
    panel = root.querySelector('.tx-maker__panel'),
    canvas = view.querySelector('canvas'),
    stat = view.querySelector('.tx-maker__stat');
  const $ = (act) => view.querySelector(`[data-act="${act}"]`);
  const scene = new THREE.Scene();
  const V = {},
    SPEC = {};
  for (const s of ST) {
    for (const p of s.P) {
      SPEC[p[0]] = p;
      V[p[0]] = p[5];
    }
    if (s.tog) V[s.tog] = 0;
  }
  const dec = (st) => (st < 0.01 ? 3 : st < 0.1 ? 2 : st < 1 ? 1 : 0);
  const fmtv = (k, v) => {
    const p = SPEC[k];
    return (+v).toFixed(dec(p[4])) + (p[6] ? (p[6] === '°' || p[6] === '×' ? '' : ' ') + p[6] : '');
  };
  panel.innerHTML = ST.map(
    (s) =>
      `<section class="tx-stg${s.tog && !V[s.tog] ? ' is-off' : ''}" data-s="${s.id}"><header><b class="px">${s.n}</b><h4>${s.t}<small>${s.d}</small></h4>${s.tog ? `<button class="tx-tog" type="button" data-t="${s.tog}" aria-pressed="${!!V[s.tog]}" aria-label="${s.t} on or off"></button>` : ''}</header>` +
      s.P.map(
        (p) =>
          `<label class="tx-sl"><span>${p[1]}</span><output data-o="${p[0]}">${fmtv(p[0], V[p[0]])}</output><input type="range" data-k="${p[0]}" min="${p[2]}" max="${p[3]}" step="${p[4]}" value="${V[p[0]]}"></label>`,
      ).join('') +
      `</section>`,
  ).join('');
  const inputs = {},
    outputs = {};
  for (const el of panel.querySelectorAll('input')) inputs[el.dataset.k] = el;
  for (const el of panel.querySelectorAll('output')) outputs[el.dataset.o] = el;
  function sync() {
    for (const k in SPEC) {
      const r = inputs[k];
      r.value = V[k];
      outputs[k].textContent = fmtv(k, V[k]);
    }
    for (const b of panel.querySelectorAll('.tx-tog')) {
      const on = !!V[b.dataset.t];
      b.setAttribute('aria-pressed', on);
      b.closest('.tx-stg').classList.toggle('is-off', !on);
    }
  }
  panel.addEventListener('input', (e) => {
    const k = e.target.dataset.k;
    if (!k) return;
    V[k] = +e.target.value;
    outputs[k].textContent = fmtv(k, V[k]);
    setPre(null);
    req();
  });
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('.tx-tog');
    if (!b) return;
    V[b.dataset.t] = V[b.dataset.t] ? 0 : 1;
    sync();
    setPre(null);
    req();
  });
  function setPre(n) {
    for (const b of view.querySelectorAll('[data-pre]')) b.setAttribute('aria-pressed', b.dataset.pre === n);
  }
  view.querySelector('.tx-maker__bar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pre]');
    if (!b) return;
    for (const k in SPEC) V[k] = SPEC[k][5];
    for (const k in FINAL_ON) V[k] = 0;
    sync();
    setPre(b.dataset.pre);
    setBase(b.dataset.pre);
  });
  /* rand_new / rand_apply: amount 0.7, randomly switch stages */
  const SAFE = {
    relief_gain: [0.5, 3.5],
    swirl_twist: [-120, 120],
    flow_amp: [0, 10],
    gap_count: [10, 90],
    gap_size: [2, 12],
    gap_stretch: [0.6, 2.5],
    wall_thin: [-1, 2],
    arms_stretch: [0.7, 1.4],
    arms_spread: [-0.12, 0.3],
    arms_thick: [0.75, 1.4],
    twist_turns: [-1, 1],
    taper_top: [0.85, 1.25],
    bulge: [-0.12, 0.18],
    melt_dilate: [-0.5, 2.5],
    drip_amp: [0, 9],
    cell_freq: [18, 70],
    strut_w: [1.8, 6],
    fin_count: [24, 100],
    fin_w: [1, 5],
    spine_w: [2, 7],
    cage_cell: [8, 22],
    strut_r: [0.8, 2.4],
  };
  $('dice').addEventListener('click', () => {
    const A = 0.5;
    for (const k in SPEC) {
      if (/^mask_|_scale$/.test(k)) continue;
      const p = SPEC[k],
        lo = SAFE[k] ? SAFE[k][0] : p[2],
        hi = SAFE[k] ? SAFE[k][1] : p[3];
      let v = p[5] + (lo + Math.random() * (hi - lo) - p[5]) * A;
      v = Math.round(v / p[4]) * p[4];
      V[k] = Math.min(hi, Math.max(lo, v));
    }
    for (const s of ST) if (s.tog) V[s.tog] = Math.random() < 0.5 ? 1 : 0;
    /* at most two cutting stages at once, so the sleeve stays a sleeve */
    const cuts = ['gaps_on', 'perf_on', 'louv_on', 'lattice_on'].filter((k) => V[k]);
    while (cuts.length > 2) V[cuts.splice((Math.random() * cuts.length) | 0, 1)[0]] = 0;
    if (!ST.some((s) => s.tog && V[s.tog])) V.helix_on = 1;
    sync();
    setPre(null);
    req();
  });
  $('copy').addEventListener('click', async () => {
    const o = {};
    for (const k in SPEC) {
      const p = SPEC[k];
      o[k] = +(p[6] === 'mm' ? V[k] / 1000 : V[k]).toPrecision(5);
    }
    for (const s of ST) if (s.tog) o[s.tog] = V[s.tog];
    const txt = `hou.node('/obj/lava_lamp/SLEEVE_CONTROLS').setParms(${JSON.stringify(o)})`;
    try {
      await navigator.clipboard.writeText(txt);
      $('copy').textContent = 'copied ✓';
    } catch (e) {
      $('copy').textContent = 'copy blocked';
    }
    setTimeout(() => ($('copy').textContent = 'copy Houdini parms'), 1800);
  });

  /* ---- base mesh + topology ---- */
  let B, N0, IDX, nv, adjS, adjN, geo, mesh, restA;
  const Rref = 75,
    GY0 = -60,
    GY = 960;
  const GM = document.createElement('canvas');
  /* the map of the gaps is drawn and sent to the graphics chip anew at every change: a quarter of the size on phones */
  const GS = light ? 1024 : 2048;
  GM.width = GM.height = GS;
  const gx = GM.getContext('2d');
  const gtex = new THREE.CanvasTexture(GM);
  gtex.wrapS = THREE.RepeatWrapping;
  gtex.minFilter = THREE.LinearFilter;
  gtex.generateMipmaps = false;
  function topo() {
    const deg = new Uint32Array(nv);
    for (let i = 0; i < IDX.length; i++) deg[IDX[i]] += 2;
    adjS = new Uint32Array(nv + 1);
    for (let i = 0; i < nv; i++) adjS[i + 1] = adjS[i] + deg[i];
    adjN = new Uint32Array(adjS[nv]);
    const f = adjS.slice(0, nv);
    for (let t = 0; t < IDX.length; t += 3) {
      const a = IDX[t],
        b = IDX[t + 1],
        c = IDX[t + 2];
      adjN[f[a]++] = b;
      adjN[f[a]++] = c;
      adjN[f[b]++] = a;
      adjN[f[b]++] = c;
      adjN[f[c]++] = a;
      adjN[f[c]++] = b;
    }
  }
  function lap(src, it, w = 0.5) {
    let a = Float32Array.from(src),
      b = new Float32Array(src.length);
    for (let k = 0; k < it; k++) {
      for (let i = 0; i < nv; i++) {
        let sx = 0,
          sy = 0,
          sz = 0;
        const s = adjS[i],
          e = adjS[i + 1],
          n = e - s;
        if (!n) {
          b[i * 3] = a[i * 3];
          b[i * 3 + 1] = a[i * 3 + 1];
          b[i * 3 + 2] = a[i * 3 + 2];
          continue;
        }
        for (let j = s; j < e; j++) {
          const q = adjN[j] * 3;
          sx += a[q];
          sy += a[q + 1];
          sz += a[q + 2];
        }
        b[i * 3] = a[i * 3] + (sx / n - a[i * 3]) * w;
        b[i * 3 + 1] = a[i * 3 + 1] + (sy / n - a[i * 3 + 1]) * w;
        b[i * 3 + 2] = a[i * 3 + 2] + (sz / n - a[i * 3 + 2]) * w;
      }
      [a, b] = [b, a];
    }
    return a;
  }
  function normals(P) {
    const N = new Float32Array(P.length);
    for (let t = 0; t < IDX.length; t += 3) {
      const a = IDX[t] * 3,
        b = IDX[t + 1] * 3,
        c = IDX[t + 2] * 3;
      const ux = P[b] - P[a],
        uy = P[b + 1] - P[a + 1],
        uz = P[b + 2] - P[a + 2],
        vx = P[c] - P[a],
        vy = P[c + 1] - P[a + 1],
        vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx;
      for (const q of [a, b, c]) {
        N[q] += nx;
        N[q + 1] += ny;
        N[q + 2] += nz;
      }
    }
    for (let i = 0; i < N.length; i += 3) {
      const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1;
      N[i] /= l;
      N[i + 1] /= l;
      N[i + 2] /= l;
    }
    return N;
  }
  const memo = {};
  function taubin(src, it) {
    let a = Float32Array.from(src);
    for (let k = 0; k < it; k++) {
      a = lap(a, 1, 0.5);
      a = lap(a, 1, -0.53);
    }
    return a;
  }
  function smoothBase(it) {
    if (memo.sit !== it) {
      memo.sit = it;
      memo.S = taubin(B, Math.max(1, Math.round(it / 2)));
      memo.SN = normals(memo.S);
    }
    return memo;
  }
  function bbox(P) {
    let y0 = 1e9,
      y1 = -1e9;
    for (let i = 1; i < P.length; i += 3) {
      if (P[i] < y0) y0 = P[i];
      if (P[i] > y1) y1 = P[i];
    }
    return [y0, y1];
  }

  /* ---- the chain ---- */
  function cook() {
    const v = V,
      P = Float32Array.from(B);
    const y0 = v.mask_ymin,
      y1 = v.mask_ymax,
      fo = Math.max(0.01, v.mask_falloff);
    const M = (y) => ss1(y0 - fo, y0, y) * (1 - ss1(y1, y1 + fo, y));
    const groove = new Float32Array(nv);
    /* 1a swirl_depth: P += (sculpt - smoothed) * lerp(1, gain, m) */
    if (v.base_on) {
      const { S, SN } = smoothBase(v.relief_size | 0);
      for (let i = 0; i < nv; i++) {
        const q = i * 3,
          dx = B[q] - S[q],
          dy = B[q + 1] - S[q + 1],
          dz = B[q + 2] - S[q + 2];
        groove[i] = dx * SN[q] + dy * SN[q + 1] + dz * SN[q + 2];
        const k = (v.relief_gain - 1) * M(B[q + 1]),
          dl = Math.hypot(dx, dy, dz) * Math.abs(k),
          cl = dl > 9 ? 9 / dl : 1;
        P[q] += dx * k * cl;
        P[q + 1] += dy * k * cl;
        P[q + 2] += dz * k * cl;
      }
      /* 1b swirl_warp */
      const ff = v.flow_freq / 1000,
        fs = v.flow_seed * 7.13,
        fa = v.flow_amp;
      for (let i = 0; i < nv; i++) {
        const q = i * 3,
          x = P[q],
          y = P[q + 1],
          z = P[q + 2],
          m = M(y);
        if (!m) continue;
        const h = Math.min(1, Math.max(0, (y - y0) / Math.max(1, y1 - y0))),
          r = Math.hypot(x, z);
        let a = Math.atan2(z, x);
        let da =
            ((v.swirl_twist * Math.PI) / 180) * h +
            ((v.swirl_wave_amp * Math.PI) / 180) * Math.sin(2 * Math.PI * (v.swirl_wave_freq * h + v.swirl_wave_phase)),
          dy = 0;
        if (fa > 0) {
          const nn = on3(Math.cos(a) * Rref * ff + fs, y * ff + fs, Math.sin(a) * Rref * ff + fs, 2);
          da += (fa * nn[0]) / Math.max(r, 10);
          dy = fa * nn[1] * m;
        }
        a += da * m;
        P[q] = r * Math.cos(a);
        P[q + 1] = y + dy;
        P[q + 2] = r * Math.sin(a);
      }
    }
    /* 1c gaps: scatter by groove density, cut in the unrolled (angle·R, y) plane */
    gx.setTransform(1, 0, 0, 1, 0, 0);
    gx.fillStyle = '#000';
    gx.fillRect(0, 0, GM.width, GM.height);
    gx.fillStyle = '#fff';
    if (v.gaps_on && v.gap_count > 0) {
      const tri = IDX.length / 3,
        cum = new Float64Array(tri + 1);
      for (let t = 0; t < tri; t++) {
        const a = IDX[t * 3],
          b = IDX[t * 3 + 1],
          c = IDX[t * 3 + 2];
        let d = 0;
        for (const p of [a, b, c]) {
          const g = Math.min(1, Math.max(0, -groove[p] / 1.5));
          d += M(P[p * 3 + 1]) * (1 - v.gap_grooves + v.gap_grooves * (0.02 + g * g));
        }
        const A3 = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]],
          C3 = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]];
        const ar = Math.hypot(A3[1] * C3[2] - A3[2] * C3[1], A3[2] * C3[0] - A3[0] * C3[2], A3[0] * C3[1] - A3[1] * C3[0]);
        cum[t + 1] = cum[t] + (ar * d) / 3;
      }
      const C = [];
      let sd = v.gap_seed * 1.618 + 0.37;
      for (let g = 0; g < v.gap_count; g++) {
        let u = rnd(sd + g * 7.31) * cum[tri],
          lo = 0,
          hi = tri;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (cum[mid + 1] < u) lo = mid + 1;
          else hi = mid;
        }
        const t = lo,
          r1 = Math.sqrt(rnd(sd + g * 3.7 + 1)),
          r2 = rnd(sd + g * 5.9 + 2),
          a = IDX[t * 3] * 3,
          b = IDX[t * 3 + 1] * 3,
          c = IDX[t * 3 + 2] * 3;
        const px = (1 - r1) * P[a] + r1 * (1 - r2) * P[b] + r1 * r2 * P[c],
          py = (1 - r1) * P[a + 1] + r1 * (1 - r2) * P[b + 1] + r1 * r2 * P[c + 1],
          pz = (1 - r1) * P[a + 2] + r1 * (1 - r2) * P[b + 2] + r1 * r2 * P[c + 2];
        const ps = Math.max(0.5, v.gap_size * (1 + v.gap_size_var * (rnd(g * 3.1 + 0.7 + sd) - 0.5) * 1.6)),
          an = ((v.gap_angle + v.gap_angle_jit * (rnd(g * 5.7 + 1.3 + sd) - 0.5) * 2) * Math.PI) / 180;
        const cu = Math.atan2(pz, px) * Rref;
        for (const k of [-1, 0, 1])
          C.push([
            cu + k * 2 * Math.PI * Rref,
            py,
            ps,
            Math.max(1e-3, v.gap_stretch),
            Math.cos(an),
            Math.sin(an),
            ps * Math.max(1, v.gap_stretch),
          ]);
      }
      const W = GM.width,
        Hh = GM.height,
        cw = 2 * Math.PI * Rref,
        sx = W / cw,
        sy = Hh / GY;
      for (const c of C) {
        if (c[0] < -Math.PI * Rref - c[6] || c[0] > Math.PI * Rref + c[6]) continue;
        gx.save();
        gx.translate((c[0] + Math.PI * Rref) * sx, (c[1] - GY0) * sy);
        gx.scale(sx, sy);
        gx.rotate(-Math.atan2(c[5], c[4]));
        gx.beginPath();
        gx.ellipse(0, 0, c[2], c[2] * c[3], 0, 0, Math.PI * 2);
        gx.fill();
        gx.restore();
      }
    }
    gtex.needsUpdate = true;
    restA.set(P);
    if (v.gaps_on && v.wall_thin) {
      const Nn = normals(P);
      for (let i = 0; i < nv; i++) {
        const q = i * 3,
          m = M(P[q + 1]) * v.wall_thin;
        P[q] -= Nn[q] * m;
        P[q + 1] -= Nn[q + 1] * m;
        P[q + 2] -= Nn[q + 2] * m;
      }
    }
    /* 2 arms: pieces above the zone start, per-arm centre lines, then thickness/stretch/spread/twist/sway */
    if (v.arms_on) {
      const st = v.arms_start,
        par = new Int32Array(nv).fill(-1),
        inZ = new Uint8Array(nv);
      const find = (x) => {
        while (par[x] !== x) {
          par[x] = par[par[x]];
          x = par[x];
        }
        return x;
      };
      for (let t = 0; t < IDX.length; t += 3) {
        const a = IDX[t],
          b = IDX[t + 1],
          c = IDX[t + 2];
        if ((P[a * 3 + 1] + P[b * 3 + 1] + P[c * 3 + 1]) / 3 < st) continue;
        for (const p of [a, b, c]) {
          if (par[p] < 0) par[p] = p;
          inZ[p] = 1;
        }
        const ra = find(a),
          rb = find(b),
          rc = find(c);
        par[rb] = ra;
        par[find(rc)] = ra;
      }
      const cnt = new Map();
      let np = 0;
      for (let i = 0; i < nv; i++)
        if (inZ[i]) {
          np++;
          const r = find(i);
          let e = cnt.get(r);
          if (!e) {
            e = { n: 0, x: 0, z: 0 };
            cnt.set(r, e);
          }
          e.n++;
          e.x += P[i * 3];
          e.z += P[i * 3 + 2];
        }
      const thr = Math.max(40, 0.02 * np);
      let big = [...cnt.entries()].filter(([, e]) => e.n >= thr);
      if (!big.length) big = [...cnt.entries()];
      big.sort((A, B2) => Math.atan2(A[1].z, A[1].x) - Math.atan2(B2[1].z, B2[1].x));
      const ang = big.map(([, e]) => Math.atan2(e.z, e.x)),
        armOf = new Map();
      big.forEach(([r], k) => armOf.set(r, k));
      for (const [r, e] of cnt)
        if (!armOf.has(r)) {
          const a = Math.atan2(e.z, e.x);
          let best = 1e9,
            bi = 0;
          ang.forEach((b, k) => {
            let d = Math.abs(a - b);
            d = Math.min(d, 2 * Math.PI - d);
            if (d < best) {
              best = d;
              bi = k;
            }
          });
          armOf.set(r, bi);
        }
      const na = big.length,
        NB = 48;
      let zy1 = st + 1;
      for (let i = 0; i < nv; i++) if (inZ[i] && P[i * 3 + 1] > zy1) zy1 = P[i * 3 + 1];
      const L = Math.max(1e-3, zy1 - st),
        bc = new Float32Array(na * NB * 3),
        bn = new Float32Array(na * NB),
        arm = new Int32Array(nv).fill(-1);
      for (let i = 0; i < nv; i++)
        if (inZ[i]) {
          const a = armOf.get(find(i));
          arm[i] = a;
          const b = Math.min(NB - 1, Math.max(0, (((P[i * 3 + 1] - st) / L) * NB) | 0)),
            o = a * NB + b;
          bc[o * 3] += P[i * 3];
          bc[o * 3 + 2] += P[i * 3 + 2];
          bn[o]++;
        }
      for (let a = 0; a < na; a++) {
        for (let b = 0; b < NB; b++) {
          const o = a * NB + b;
          if (bn[o] > 0) {
            bc[o * 3] /= bn[o];
            bc[o * 3 + 2] /= bn[o];
          }
        }
        for (let pass = 0; pass < 2; pass++)
          for (let b = 0; b < NB; b++) {
            const j = pass ? NB - 1 - b : b,
              n = pass ? j + 1 : j - 1,
              o = a * NB + j,
              on = a * NB + n;
            if (bn[o] === 0 && n >= 0 && n < NB && bn[on] > 0) {
              bc[o * 3] = bc[on * 3];
              bc[o * 3 + 2] = bc[on * 3 + 2];
              bn[o] = 0.5;
            }
          }
      }
      const sd = v.arms_seed,
        bl = Math.max(0.1, v.arms_blend);
      for (let i = 0; i < nv; i++) {
        const a = arm[i];
        if (a < 0) continue;
        const q = i * 3;
        let x = P[q],
          y = P[q + 1],
          z = P[q + 2];
        const w = ss1(st, st + bl, y);
        if (w <= 0) continue;
        const k1 = 1 + v.arms_var * (rnd(a * 13.1 + sd) - 0.5) * 2,
          k2 = 1 + v.arms_var * (rnd(a * 7.7 + sd + 3) - 0.5) * 2,
          k3 = 1 + v.arms_var * (rnd(a * 3.3 + sd + 9) - 0.5) * 2;
        const tb = Math.min(NB - 1, Math.max(0, ((y - st) / L) * NB - 0.5)),
          b0 = Math.floor(tb),
          b1 = Math.min(b0 + 1, NB - 1),
          f = tb - b0,
          o0 = (a * NB + b0) * 3,
          o1 = (a * NB + b1) * 3;
        const cx = bc[o0] + (bc[o1] - bc[o0]) * f,
          cz = bc[o0 + 2] + (bc[o1 + 2] - bc[o0 + 2]) * f;
        x += (x - cx) * (v.arms_thick - 1) * w;
        z += (z - cz) * (v.arms_thick - 1) * w;
        const hy = Math.max(0, y - st),
          t = hy / L;
        y += hy * (v.arms_stretch * k1 - 1) * w;
        const r = Math.hypot(x, z);
        if (r > 1e-6) {
          const s = (v.arms_spread * k2 * hy * w) / r;
          x += x * s;
          z += z * s;
        }
        const an = ((v.arms_twist * k3 * Math.PI) / 180) * t * w,
          ca = Math.cos(an),
          sa = Math.sin(an);
        [x, z] = [x * ca - z * sa, x * sa + z * ca];
        const sw = on3(a * 5.31 + sd, (P[q + 1] / 1000) * v.arms_sway_freq, 0, 2);
        x += sw[0] * v.arms_sway * t * w;
        z += sw[2] * v.arms_sway * t * w;
        P[q] = x;
        P[q + 1] = y;
        P[q + 2] = z;
      }
    }
    /* 3 helix twist + taper + bulge */
    if (v.helix_on) {
      const [b0, b1] = bbox(P),
        H = Math.max(1, b1 - b0);
      for (let i = 0; i < nv; i++) {
        const q = i * 3,
          m = M(P[q + 1]),
          h = (P[q + 1] - b0) / H,
          an = 2 * Math.PI * v.twist_turns * Math.pow(Math.max(0, h), v.twist_bias) * m;
        let sc = 1 + (v.taper_top - 1) * h + v.bulge * Math.sin(h * Math.PI);
        sc = 1 + (sc - 1) * m;
        const c = Math.cos(an),
          s = Math.sin(an),
          x = P[q],
          z = P[q + 2];
        P[q] = (x * c - z * s) * sc;
        P[q + 2] = (x * s + z * c) * sc;
      }
    }
    /* 4 melt: smooth (vdbsmoothsdf) + swell + drips sagging toward the bottom */
    let Q = P;
    if (v.melt_on) {
      if (v.melt_smooth > 0) Q = lap(P, Math.round(v.melt_smooth * 0.6 + 3), 0.5);
      const Nn = normals(Q),
        [b0, b1] = bbox(Q),
        f = v.drip_freq / 1000,
        sd = v.drip_seed * 17.31;
      for (let i = 0; i < nv; i++) {
        const q = i * 3,
          m = M(Q[q + 1]);
        if (!m) continue;
        const n = on1(Q[q] * f + sd, (Q[q + 1] * f) / v.drip_stretch + sd, Q[q + 2] * f + sd, 3),
          sag = 1 - ss1(b0, b1, Q[q + 1]);
        const d = m * (v.melt_dilate + v.drip_amp * n * (0.5 + 0.5 * sag));
        Q[q] += Nn[q] * d;
        Q[q + 1] += Nn[q + 1] * d;
        Q[q + 2] += Nn[q + 2] * d;
      }
    }
    /* placement: radial + height scale */
    for (let i = 0; i < nv; i++) {
      const q = i * 3;
      Q[q] *= v.radial_scale;
      Q[q + 2] *= v.radial_scale;
      Q[q + 1] *= v.height_scale;
    }
    return Q;
  }

  /* ---- material: brochure false colour + per-pixel volume cuts (perforation, louvres, lattice) + gap attribute ---- */
  const mkVS = `attribute vec3 rest;varying vec3 vR;varying vec3 vP;varying vec3 vN;varying vec3 vV;
void main(){vR=rest;vP=position;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`;
  const mkFS = `precision highp float;uniform sampler2D gmask;varying vec3 vR;varying vec3 vP;varying vec3 vN;varying vec3 vV;
uniform float gapOn,perfOn,louvOn,latOn,y0,y1,fo,by0,by1,rs,hs;
uniform float cellF,strutW,cellS,cellSeed,finN,finW,spN,spW,tilt,cage,strutR;
${ramp}
vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
void main(){
 vec3 p=vec3(vP.x/rs,vP.y/hs,vP.z/rs);float m=smoothstep(y0-fo,y0,p.y)*(1.-smoothstep(y1,y1+fo,p.y));
 /* every cut returns a signed value (<0 keep, >0 cut). Edges are antialiased in screen space, rims are a constant ~2 px,
    and patterns finer than the screen can resolve fade to shading instead of shredding into noise. */
 float cov=1.,rim=0.,shade=0.;
 if(gapOn>.5){vec2 gu=vec2(atan(vR.z,vR.x)/6.2831853+.5,1.-(vR.y+60.)/960.);float g=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)g+=texture2D(gmask,gu+vec2(float(i),float(j))*.0012).r;g/=9.;
  float val=g-.5,w=max(fwidth(val),1e-4);cov=min(cov,1.-smoothstep(-w*.7,w*.7,val));rim=max(rim,1.-smoothstep(w*.5,w*2.2,-val));}
 float r=length(p.xz),ang=atan(p.z,p.x),ang2=atan(-p.z,-p.x);
 float fwA=min(fwidth(ang),fwidth(ang2))/6.2831853;
 if(perfOn>.5&&m>.5){float per=max(3.,floor(6.2831853*.07*cellF+.5));
  vec2 x=vec2((ang/6.2831853+.5)*per,p.y/1000./cellS*cellF+cellSeed*3.71);vec2 n=floor(x),f=fract(x);float f1=8.,f2=8.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(float(i),float(j)),c=n+g;c.x=mod(c.x,per);vec2 rr=g+h2(c)-f;float d=length(rr);if(d<f1){f2=f1;f1=d;}else if(d<f2)f2=d;}
  float val=.5*(f2-f1)/cellF*1000.-strutW,w=max(fwidth(val),1e-3);
  float ppc=1./max(max(fwA*per,fwidth(x.y)),1e-4),lod=smoothstep(3.,8.,ppc);
  float c=1.-smoothstep(-w*.7,w*.7,val);cov=min(cov,mix(1.,c,lod));shade=max(shade,(1.-lod)*(1.-c));rim=max(rim,lod*(1.-smoothstep(w*.5,w*2.2,-val)));}
 if(louvOn>.5&&m>.5){float H=max(1.,by1-by0),a=ang/6.2831853,pitch=H/max(1.,finN);float u=(p.y-by0+a*tilt*pitch)/pitch;
  float dF=abs(fract(u)-.5)*pitch,dS=1e3,lodS=1.;
  if(spN>0.){float v=a*spN;dS=abs(fract(v)-.5)/spN*6.2831853*r;lodS=smoothstep(3.,8.,1./max(fwA*spN,1e-4));}
  float lodF=smoothstep(3.,8.,1./max(fwidth(u),1e-4)),lod=min(lodF,lodS);
  float keep=min(dF-finW,dS-spW),w=max(fwidth(keep),1e-3);
  float c=1.-smoothstep(-w*.7,w*.7,keep);cov=min(cov,mix(1.,c,lod));shade=max(shade,(1.-lod)*(1.-c));rim=max(rim,lod*(1.-smoothstep(w*.5,w*2.2,-keep)));}
 if(latOn>.5&&m>.5)discard;
 if(cov<.02)discard;
 vec3 n=normalize(vN);vec3 v=normalize(vV);
 /* a cut exposes the inside of the wall: draw it as a flat solid section, so holes read as cuts through material */
 if(!gl_FrontFacing){float sh=.85+.15*dot(-n,normalize(vec3(-.45,.65,.6)));gl_FragColor=vec4(vec3(.16,.11,.42)*sh,cov);return;}
 float dd=dot(n,normalize(vec3(-.45,.65,.6)))*.5+.5,ff=pow(max(dot(n,v),0.),.7);
 vec3 col=ramp(clamp(dd*.85+ff*.3-.2,0.,1.));col*=1.-.45*shade;col=mix(col,vec3(.05,.03,.16),rim*.8);
 gl_FragColor=vec4(col,cov);}`;
  const U = { gmask: { value: gtex } };
  for (const k of 'gapOn perfOn louvOn latOn y0 y1 fo by0 by1 rs hs cellF strutW cellS cellSeed finN finW spN spW tilt cage strutR'.split(
    ' ',
  ))
    U[k] = { value: 0 };
  const mkMat = new THREE.ShaderMaterial({ vertexShader: mkVS, fragmentShader: mkFS, uniforms: U, side: THREE.DoubleSide });
  mkMat.alphaToCoverage = true;

  /* ---- 8 lattice: slab_7 reduce > remesh(cage_cell) > convertline > polywire(strut_r), surface kept outside the region ---- */
  const instVS = `varying vec3 vN;varying vec3 vV;
void main(){vec4 p=vec4(position,1.);vec3 n=normal;
#ifdef USE_INSTANCING
p=instanceMatrix*p;n=mat3(instanceMatrix)*n;
#endif
vec4 mv=modelViewMatrix*p;vN=normalize(normalMatrix*n);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`;
  const strutMat = new THREE.ShaderMaterial({
    vertexShader: instVS,
    fragmentShader: strutShader,
    uniforms: { mode: { value: 0 }, heat: { value: 0 }, amp: { value: 0 }, time: { value: 0 } },
  });
  const cylG = new THREE.CylinderGeometry(1, 1, 1, 7, 1, true),
    sphG = new THREE.SphereGeometry(1, 8, 6);
  let struts = null,
    joints = null,
    nStruts = 0;
  function clearLattice() {
    for (const o of [struts, joints])
      if (o) {
        scene.remove(o);
        o.dispose();
      }
    struts = joints = null;
    nStruts = 0;
  }
  function buildLattice(P) {
    clearLattice();
    if (!V.lattice_on) return;
    const hs = V.height_scale,
      fo = Math.max(0.01, V.mask_falloff) * hs,
      ry0 = V.mask_ymin * hs,
      ry1 = V.mask_ymax * hs;
    const [b0, b1] = bbox(P),
      TB = 240,
      YS = 3,
      YB = Math.ceil((b1 - b0) / YS) + 2,
      map = new Float32Array(TB * YB);
    /* cylindrical envelope of the current sleeve: outermost radius per (angle, height) bin */
    for (let i = 0; i < nv; i++) {
      const q = i * 3,
        x = P[q],
        y = P[q + 1],
        z = P[q + 2],
        r = Math.hypot(x, z);
      const ti = ((Math.floor(((Math.atan2(z, x) + Math.PI) / (2 * Math.PI)) * TB) % TB) + TB) % TB,
        yi = Math.floor((y - b0) / YS),
        o = yi * TB + ti;
      if (r > map[o]) map[o] = r;
    }
    const at = (t, y) => map[y * TB + (((t % TB) + TB) % TB)];
    for (let pass = 0; pass < 6; pass++) {
      const nx = map.slice();
      for (let y = 0; y < YB; y++)
        for (let t = 0; t < TB; t++) {
          if (map[y * TB + t]) continue;
          let s = 0,
            n = 0;
          for (const [dt, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
            [2, 0],
            [-2, 0],
          ]) {
            const yy = y + dy;
            if (yy < 0 || yy >= YB) continue;
            const v = at(t + dt, yy);
            if (v) {
              s += v;
              n++;
            }
          }
          if (n) nx[y * TB + t] = s / n;
        }
      map.set(nx);
    }
    let rs = 0,
      rn = 0;
    for (const v of map)
      if (v) {
        rs += v;
        rn++;
      }
    const Ravg = rn ? rs / rn : 80;
    const cell = Math.max(4, V.cage_cell),
      nC = Math.max(8, Math.round((2 * Math.PI * Ravg) / cell)),
      dy = cell * 0.866;
    const ya = Math.max(b0 + 1, ry0),
      yb = Math.min(b1 - 1, ry1 + fo),
      rows = Math.max(0, Math.floor((yb - ya) / dy) + 1);
    const node = [];
    for (let j = 0; j < rows; j++) {
      const y = ya + j * dy,
        yi = Math.min(YB - 1, Math.max(0, Math.round((y - b0) / YS)));
      const row = [];
      for (let i = 0; i < nC; i++) {
        const th = ((i + (j & 1) * 0.5) / nC) * 2 * Math.PI - Math.PI,
          ti = Math.floor(((th + Math.PI) / (2 * Math.PI)) * TB),
          r = at(ti, yi);
        row.push(r > 1 ? new THREE.Vector3(r * Math.cos(th), y, r * Math.sin(th)) : null);
      }
      node.push(row);
    }
    const E = [];
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < nC; i++) {
        const a = node[j][i];
        if (!a) continue;
        const c1 = node[j][(i + 1) % nC];
        if (c1) E.push([a, c1]);
        if (j + 1 < rows) {
          const up = node[j + 1];
          const d1 = up[i],
            d2 = up[(((i + (j & 1 ? 1 : -1)) % nC) + nC) % nC];
          if (d1) E.push([a, d1]);
          if (d2) E.push([a, d2]);
        }
      }
    if (!E.length) return;
    const sr = V.strut_r,
      m4 = new THREE.Matrix4(),
      qq = new THREE.Quaternion(),
      UP = new THREE.Vector3(0, 1, 0),
      dv = new THREE.Vector3(),
      mid = new THREE.Vector3(),
      sc = new THREE.Vector3();
    struts = new THREE.InstancedMesh(cylG, strutMat, E.length);
    E.forEach(([a, c], k) => {
      dv.subVectors(c, a);
      const L = dv.length();
      mid.addVectors(a, c).multiplyScalar(0.5);
      qq.setFromUnitVectors(UP, dv.multiplyScalar(1 / L));
      sc.set(sr, L, sr);
      m4.compose(mid, qq, sc);
      struts.setMatrixAt(k, m4);
    });
    const J = node.flat().filter(Boolean);
    joints = new THREE.InstancedMesh(sphG, strutMat, J.length);
    qq.identity();
    sc.setScalar(sr * 1.2);
    J.forEach((p, k) => {
      m4.compose(p, qq, sc);
      joints.setMatrixAt(k, m4);
    });
    scene.add(struts, joints);
    nStruts = E.length;
  }

  /* ---- viewer ---- */
  const cam = new THREE.PerspectiveCamera(26, 1, 10, 20000);
  scene.add(floorRing(140, 142));
  const ctl = new OrbitControls(cam, canvas);
  Object.assign(ctl, {
    enableDamping: true,
    enablePan: false,
    minDistance: 180,
    maxDistance: 4000,
    autoRotate: !reduced,
    autoRotateSpeed: 0.8,
  });
  /* the wheel keeps scrolling the page and a finger still scrolls it vertically; pinch or ctrl + wheel zooms */
  ctl.enableZoom = !finePointer;
  canvas.style.touchAction = 'pan-y';
  const zoomBy = (f) => {
    const d = cam.position.clone().sub(ctl.target);
    const L = Math.min(ctl.maxDistance, Math.max(ctl.minDistance, d.length() * f));
    cam.position.copy(ctl.target).add(d.setLength(L));
    ctl.update();
  };
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey || ctl.enableZoom) return;
      e.preventDefault();
      e.stopPropagation();
      zoomBy(Math.exp(e.deltaY * 0.004));
    },
    { passive: false },
  );
  $('in').addEventListener('click', () => zoomBy(0.72));
  $('out').addEventListener('click', () => zoomBy(1.38));
  let dirty = false,
    busy = false,
    framed = false,
    lastApply = 0;
  function req() {
    dirty = true;
  }
  function apply() {
    if (!geo) return;
    busy = true;
    view.classList.add('is-busy');
    setTimeout(() => {
      const t0 = performance.now();
      const P = cook();
      geo.attributes.position.array.set(P);
      geo.attributes.position.needsUpdate = true;
      geo.attributes.rest.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      buildLattice(P);
      const [b0, b1] = bbox(P);
      let w = 0;
      for (let i = 0; i < nv; i++) w = Math.max(w, Math.hypot(P[i * 3], P[i * 3 + 2]));
      U.gapOn.value = V.gaps_on;
      U.perfOn.value = V.perf_on;
      U.louvOn.value = V.louv_on;
      U.latOn.value = V.lattice_on;
      U.y0.value = V.mask_ymin;
      U.y1.value = V.mask_ymax;
      U.fo.value = Math.max(0.01, V.mask_falloff);
      U.by0.value = b0 / V.height_scale;
      U.by1.value = b1 / V.height_scale;
      U.rs.value = V.radial_scale;
      U.hs.value = V.height_scale;
      U.cellF.value = V.cell_freq;
      U.strutW.value = V.strut_w;
      U.cellS.value = V.cell_stretch;
      U.cellSeed.value = V.cell_seed;
      U.finN.value = V.fin_count;
      U.finW.value = V.fin_w;
      U.spN.value = V.spine_count;
      U.spW.value = V.spine_w;
      U.tilt.value = V.fin_tilt;
      U.cage.value = V.cage_cell;
      U.strutR.value = V.strut_r;
      const on = ST.filter((s) => s.tog && V[s.tog]).length;
      stat.innerHTML = `<b>${Math.round(b1 - b0)} mm</b>tall · Ø ${Math.round(w * 2)} mm<br>base: ${BASES[baseKey].label} · ${on} of 8 stages on${nStruts ? ` · ${nStruts.toLocaleString('en-US')} struts` : ''} · cooked in ${Math.round(performance.now() - t0)} ms`;
      const mid = (b1 + b0) / 2;
      if (!framed) {
        framed = true;
        const d = 1.32 * Math.max((b1 - b0) / 2 / Math.tan(THREE.MathUtils.degToRad(13)), 400);
        cam.position.set(d * 0.3, mid + d * 0.12, d * 0.95);
        ctl.target.set(0, mid, 0);
        ctl.update();
      } else {
        const dy = mid - ctl.target.y;
        ctl.target.y += dy;
        cam.position.y += dy;
        ctl.update();
      }
      busy = false;
      view.classList.remove('is-busy');
    }, 16);
  }
  const BASES = { final: { url: 'hi/final', label: 'final sleeve' }, bare: { url: 'hi/e1', label: 'original sculpt' } };
  let baseKey = 'final',
    baseTok = 0;
  function setBase(k) {
    baseKey = k;
    const tok = ++baseTok;
    view.classList.add('is-busy');
    loadModel(BASES[k].url)
      .then((g) => {
        if (tok !== baseTok) return;
        nv = g.attributes.position.count;
        B = Float32Array.from(g.attributes.position.array);
        IDX = Uint16Array.from(g.index.array);
        let vol = 0;
        for (let t = 0; t < IDX.length; t += 3) {
          const a = IDX[t] * 3,
            b = IDX[t + 1] * 3,
            c = IDX[t + 2] * 3;
          vol +=
            B[a] * (B[b + 1] * B[c + 2] - B[b + 2] * B[c + 1]) -
            B[a + 1] * (B[b] * B[c + 2] - B[b + 2] * B[c]) +
            B[a + 2] * (B[b] * B[c + 1] - B[b + 1] * B[c]);
        }
        if (vol < 0)
          for (let t = 0; t < IDX.length; t += 3) {
            const x = IDX[t + 1];
            IDX[t + 1] = IDX[t + 2];
            IDX[t + 2] = x;
          }
        topo();
        memo.sit = undefined;
        framed = false;
        if (geo) geo.dispose();
        geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(B), 3));
        restA = new Float32Array(nv * 3);
        geo.setAttribute('rest', new THREE.BufferAttribute(restA, 3));
        geo.setIndex(new THREE.BufferAttribute(IDX, 1));
        if (!mesh) {
          mesh = new THREE.Mesh(geo, mkMat);
          scene.add(mesh);
        } else mesh.geometry = geo;
        view.classList.add('is-ready');
        apply();
      })
      .catch(() => {
        view.querySelector('.tx-load').textContent = 'The base mesh could not be loaded';
        view.classList.remove('is-busy');
      });
  }
  /* ---- export STL: the cooked sleeve as it stands, in millimetres ---- */
  const fr1 = (x) => x - Math.floor(x);
  const h2 = (x, y) => [fr1(Math.sin(x * 127.1 + y * 311.7) * 43758.5453), fr1(Math.sin(x * 269.5 + y * 183.3) * 43758.5453)];
  function keepTri(cx, cy, cz, rx, ry, rz, gimg) {
    const rs = V.radial_scale,
      hs = V.height_scale,
      px = cx / rs,
      py = cy / hs,
      pz = cz / rs,
      fo = Math.max(0.01, V.mask_falloff);
    const sm = (a, b, v) => {
      const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const m = sm(V.mask_ymin - fo, V.mask_ymin, py) * (1 - sm(V.mask_ymax, V.mask_ymax + fo, py));
    if (V.gaps_on && gimg) {
      const u = Math.atan2(rz, rx) / (2 * Math.PI) + 0.5,
        v = 1 - (ry + 60) / 960;
      const ix = Math.min(GS - 1, Math.max(0, Math.floor(u * GS))),
        iy = Math.min(GS - 1, Math.max(0, Math.floor(v * GS)));
      if (gimg[(iy * GS + ix) * 4] > 127) return false;
    }
    const r = Math.hypot(px, pz),
      ang = Math.atan2(pz, px);
    if (V.perf_on && m > 0.5) {
      const cf = V.cell_freq,
        per = Math.max(3, Math.floor(2 * Math.PI * 0.07 * cf + 0.5));
      const X = (ang / (2 * Math.PI) + 0.5) * per,
        Y = (py / 1000 / V.cell_stretch) * cf + V.cell_seed * 3.71,
        nx = Math.floor(X),
        ny = Math.floor(Y),
        fx = X - nx,
        fy = Y - ny;
      let f1 = 8,
        f2 = 8;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          let cxx = nx + i;
          cxx = ((cxx % per) + per) % per;
          const o = h2(cxx, ny + j),
            d = Math.hypot(i + o[0] - fx, j + o[1] - fy);
          if (d < f1) {
            f2 = f1;
            f1 = d;
          } else if (d < f2) f2 = d;
        }
      if (((0.5 * (f2 - f1)) / cf) * 1000 - V.strut_w > 0) return false;
    }
    if (V.louv_on && m > 0.5) {
      const b = bbox(geo.attributes.position.array),
        H = Math.max(1, (b[1] - b[0]) / hs),
        by0 = b[0] / hs,
        a = ang / (2 * Math.PI),
        pitch = H / Math.max(1, V.fin_count);
      const u = (py - by0 + a * V.fin_tilt * pitch) / pitch,
        dF = Math.abs(fr1(u) - 0.5) * pitch;
      let dS = 1e3;
      if (V.spine_count > 0) {
        const vv = a * V.spine_count;
        dS = (Math.abs(fr1(vv) - 0.5) / V.spine_count) * 2 * Math.PI * r;
      }
      if (Math.min(dF - V.fin_w, dS - V.spine_w) > 0) return false;
    }
    if (V.lattice_on && m > 0.5) return false;
    return true;
  }
  function buildSTL() {
    const P = geo.attributes.position.array,
      R = restA,
      /* room for every triangle at once: a list that grows is copied again and again */
      tris = new Float64Array(IDX.length * 3 + [struts, joints].reduce((s, im) => s + (im ? im.count * im.geometry.index.count * 3 : 0), 0));
    let nt = 0;
    const gimg = V.gaps_on ? gx.getImageData(0, 0, GS, GS).data : null;
    for (let t = 0; t < IDX.length; t += 3) {
      const a = IDX[t] * 3,
        b = IDX[t + 1] * 3,
        c = IDX[t + 2] * 3;
      if (
        !keepTri(
          (P[a] + P[b] + P[c]) / 3,
          (P[a + 1] + P[b + 1] + P[c + 1]) / 3,
          (P[a + 2] + P[b + 2] + P[c + 2]) / 3,
          (R[a] + R[b] + R[c]) / 3,
          (R[a + 1] + R[b + 1] + R[c + 1]) / 3,
          (R[a + 2] + R[b + 2] + R[c + 2]) / 3,
          gimg,
        )
      )
        continue;
      for (const q of [a, b, c]) for (let k = 0; k < 3; k++) tris[nt++] = P[q + k];
    }
    /* lattice struts and joints, baked from their instances */
    const v3 = new THREE.Vector3(),
      m4 = new THREE.Matrix4();
    for (const im of [struts, joints]) {
      if (!im) continue;
      const g = im.geometry,
        pp = g.attributes.position,
        ix = g.index;
      for (let k = 0; k < im.count; k++) {
        im.getMatrixAt(k, m4);
        for (let t = 0; t < ix.count; t += 3)
          for (let q = 0; q < 3; q++) {
            v3.fromBufferAttribute(pp, ix.getX(t + q)).applyMatrix4(m4);
            tris[nt++] = v3.x;
            tris[nt++] = v3.y;
            tris[nt++] = v3.z;
          }
      }
    }
    const n = nt / 9,
      buf = new ArrayBuffer(84 + n * 50),
      dv = new DataView(buf);
    const head = 'TORXA sleeve - Szekeres David - make your own - mm, Y up';
    for (let i = 0; i < Math.min(80, head.length); i++) dv.setUint8(i, head.charCodeAt(i));
    dv.setUint32(80, n, true);
    let o = 84;
    for (let k = 0; k < n; k++) {
      const q = k * 9;
      /* STL is Z-up by convention: (x, y, z) here → (x, -z, y) */
      const A = [tris[q], -tris[q + 2], tris[q + 1]],
        B = [tris[q + 3], -tris[q + 5], tris[q + 4]],
        C = [tris[q + 6], -tris[q + 8], tris[q + 7]];
      const ux = B[0] - A[0],
        uy = B[1] - A[1],
        uz = B[2] - A[2],
        wx = C[0] - A[0],
        wy = C[1] - A[1],
        wz = C[2] - A[2];
      let nx = uy * wz - uz * wy,
        ny = uz * wx - ux * wz,
        nz = ux * wy - uy * wx;
      const l = Math.hypot(nx, ny, nz) || 1;
      for (const v of [nx / l, ny / l, nz / l, ...A, ...B, ...C]) {
        dv.setFloat32(o, v, true);
        o += 4;
      }
      dv.setUint16(o, 0, true);
      o += 2;
    }
    return { buf, n };
  }
  $('stl').addEventListener('click', async () => {
    if (!geo) return;
    const btn = $('stl'),
      label = btn.textContent;
    btn.textContent = 'building…';
    await new Promise((r) => setTimeout(r, 30));
    const { buf, n } = buildSTL(),
      url = URL.createObjectURL(new Blob([buf], { type: 'model/stl' })),
      a = document.createElement('a');
    a.href = url;
    a.download = `torxa_sleeve_${baseKey}.stl`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    btn.textContent = `exported · ${n.toLocaleString('en-US')} triangles`;
    setTimeout(() => {
      btn.textContent = label;
    }, 2600);
  });

  stage.add({
    canvas,
    near: () => setBase('final'),
    ready: () => !!mesh,
    draw(renderer, w, h, now, dt) {
      if (dirty && !busy && now - lastApply > (light ? 160 : 90)) {
        dirty = false;
        lastApply = now;
        apply();
      }
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      ctl.update(light ? dt / 1000 : null);
      renderer.render(scene, cam);
    },
  });
}
