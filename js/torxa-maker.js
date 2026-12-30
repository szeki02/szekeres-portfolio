// TORXA: make your own sleeve. A port of the slab_* modifier chain (SLEEVE_CONTROLS) in the Houdini file:
// the deforming stages move the vertices of the base mesh, the cutting stages are cut per pixel, and the
// lattice is built as real struts on the outer envelope. Lengths are in millimetres (metres in Houdini).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { light } from './device.js';
import { t as tr, locale } from './i18n.js';

/* The controls people play with: the three moves that made the final sleeve, and the lattice
   of its skeletal relatives. The mesh they work on is the final sleeve
   itself, so with every control on `mine` nothing is changed, and `set` writes how far the stage goes beyond it. The rest
   of the stack below stays neutral (NEUTRAL). Take an entry out and its move stays as it is on the final sleeve; add one
   to bring another move back (its stage has to be switched on in NEUTRAL). `parms` are the values for the Houdini file. */
const KNOBS = [
  {
    id: 'twist',
    t: 'Twist',
    d: 'wring the sleeve around the lamp',
    min: -1,
    max: 1,
    step: 0.01,
    mine: -0.39,
    show: (x) => `${Math.round(x * 360)}°`,
    set: (V, x) => {
      V.twist_turns = x + 0.39;
    },
    parms: (x) => ({ twist_turns: x }),
  },
  {
    /* the first 48 are cut in the mesh; more of them come larger too */
    id: 'holes',
    t: 'Openings',
    d: 'let more light out along the flow',
    min: 48,
    max: 168,
    step: 1,
    mine: 48,
    show: (x) => `${Math.round(x)}`,
    set: (V, x) => {
      V.gap_count = Math.round(x) - 48;
      V.gap_size = gapSize(x);
    },
    parms: (x) => ({ gap_count: Math.round(x), gap_size: gapSize(x) }),
  },
  {
    id: 'arms',
    t: 'Tendrils',
    d: 'melt them down or pull them up',
    min: 0.4,
    max: 1.4,
    step: 0.01,
    mine: 0.59,
    show: (x) => `${Math.round(x * 100)}%`,
    set: (V, x) => {
      V.arms_stretch = x / 0.59;
    },
    parms: (x) => ({ arms_stretch: x }),
  },
  {
    /* `lattice_top` is ours: how far up the sleeve the cage has climbed. In Houdini the stage turns the whole region to a cage. */
    id: 'lattice',
    t: 'Lattice',
    d: 'turn the wall into a cage, from the foot up',
    min: 0,
    max: 100,
    step: 1,
    mine: 0,
    show: (x) => `${Math.round(x)}%`,
    set: (V, x) => {
      V.lattice_on = x > 0 ? 1 : 0;
      V.lattice_top = x / 100;
    },
    parms: (x) => ({ lattice_on: x > 0 ? 1 : 0 }),
    /* half of the rolls stay solid, and a caged one keeps some wall for the other three to work on */
    dice: () => (Math.random() < 0.5 ? 0 : 0.15 + Math.random() * 0.6),
  },
];
const gapSize = (x) => 3.89 + ((x - 48) / 120) * 4.6;
/* what the final sleeve already has in it is not done a second time; the swirl stage only finds the grooves for the openings */
const NEUTRAL = {
  base_on: 1,
  relief_gain: 1,
  swirl_twist: 0,
  swirl_wave_amp: 0,
  flow_amp: 0,
  gaps_on: 1,
  wall_thin: 0,
  arms_on: 1,
  arms_spread: 0,
  arms_twist: 0,
  arms_thick: 1,
  arms_sway: 0,
  helix_on: 1,
  bulge: 0,
  radial_scale: 1,
};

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
  Object.assign(V, NEUTRAL);
  const K = {},
    ui = {};
  const at = (k, x) => (x - k.min) / (k.max - k.min);
  panel.innerHTML =
    KNOBS.map(
      (k) =>
        `<label class="tx-sl" data-knob="${k.id}" style="--mine:${at(k, k.mine)}"><span>${tr(k.t)}<small>${tr(k.d)}</small></span><output class="px"></output><input type="range" min="${k.min}" max="${k.max}" step="${k.step}"></label>`,
    ).join('') + '<button type="button" class="tx-btn tx-dice">' + tr('roll the dice') + '</button>';
  for (const k of KNOBS) {
    const el = panel.querySelector(`[data-knob="${k.id}"]`);
    ui[k.id] = { el, input: el.querySelector('input'), out: el.querySelector('output') };
    turnTo(k, k.mine);
  }
  function turnTo(k, x) {
    K[k.id] = x;
    k.set(V, x);
    const u = ui[k.id];
    u.input.value = x;
    u.out.textContent = k.show(x);
    u.input.setAttribute('aria-valuetext', k.show(x));
    u.el.style.setProperty('--at', at(k, x));
  }
  const mineBtn = view.querySelector('[data-pre="final"]');
  const isMine = (on) => mineBtn.setAttribute('aria-pressed', on);
  /* the dice and the way back to the final sleeve turn the controls by themselves, so the sleeve is seen to change */
  let roll = null;
  function rollTo(goal) {
    roll = { t: 0, from: { ...K }, goal };
  }
  function rolling(dt) {
    roll.t = reduced ? 1 : Math.min(1, roll.t + dt / 900);
    const e = 1 - Math.pow(1 - roll.t, 3);
    for (const k of KNOBS) turnTo(k, roll.from[k.id] + (roll.goal[k.id] - roll.from[k.id]) * e);
    if (roll.t === 1) roll = null;
    req();
  }
  panel.addEventListener('input', (e) => {
    const k = KNOBS.find((n) => ui[n.id].input === e.target);
    if (!k) return;
    roll = null;
    turnTo(k, +e.target.value);
    isMine(false);
    req();
  });
  panel.querySelector('.tx-dice').addEventListener('click', () => {
    const goal = {};
    for (const k of KNOBS) {
      /* at least a fifth of the way from where it stands, so every roll shows */
      const now = at(k, K[k.id]),
        x = k.dice ? k.dice() : (now + 0.2 + Math.random() * 0.6) % 1;
      goal[k.id] = k.min + Math.round((x * (k.max - k.min)) / k.step) * k.step;
    }
    isMine(false);
    rollTo(goal);
  });
  mineBtn.addEventListener('click', () => {
    isMine(true);
    rollTo(Object.fromEntries(KNOBS.map((k) => [k.id, k.mine])));
  });
  $('copy').addEventListener('click', async () => {
    /* the whole recipe, for the stack in the Houdini file: David's own values with the controls written over them */
    const o = { ...FINAL_ON };
    const all = Object.assign(
      Object.fromEntries(Object.keys(SPEC).map((k) => [k, SPEC[k][5]])),
      ...KNOBS.map((k) => k.parms(K[k.id])),
    );
    for (const k in all) o[k] = +(SPEC[k]?.[6] === 'mm' ? all[k] / 1000 : all[k]).toPrecision(5);
    const txt = `hou.node('/obj/lava_lamp/SLEEVE_CONTROLS').setParms(${JSON.stringify(o)})`;
    try {
      await navigator.clipboard.writeText(txt);
      $('copy').textContent = tr('copied ✓');
    } catch (e) {
      $('copy').textContent = tr('copy blocked');
    }
    setTimeout(() => ($('copy').textContent = tr('copy Houdini parms')), 1800);
  });

  /* ---- base mesh + topology ---- */
  let B, N0, IDX, nv, adjS, adjN, geo, mesh, restA;
  const Rref = 75,
    GY0 = -60,
    GY = 960;
  /* the map of the openings on the unrolled wall, 255 = cut. One byte a pixel, and only the openings themselves are redrawn */
  const GS = light ? 1024 : 2048,
    gmap = new Uint8Array(GS * GS);
  const gtex = new THREE.DataTexture(gmap, GS, GS, THREE.RedFormat, THREE.UnsignedByteType);
  gtex.wrapS = THREE.RepeatWrapping;
  gtex.minFilter = gtex.magFilter = THREE.LinearFilter;
  gtex.generateMipmaps = false;
  let drawn = []; // the boxes the last openings were drawn in
  function clearHoles() {
    for (const [x0, x1, y0, y1] of drawn) for (let y = y0; y <= y1; y++) gmap.fill(0, y * GS + x0, y * GS + x1 + 1);
    drawn = [];
  }
  /* an ellipse at u, y (mm on the unrolled wall), half axes a and b, turned by the angle of cos and sin, with a soft edge one pixel wide */
  function drawHole(u, y, a, b, cos, sin) {
    const sx = GS / (2 * Math.PI * Rref),
      sy = GS / GY,
      cx = (u + Math.PI * Rref) * sx,
      cy = (y - GY0) * sy,
      R = Math.max(a, b);
    const x0 = Math.max(0, Math.floor(cx - R * sx - 1)),
      x1 = Math.min(GS - 1, Math.ceil(cx + R * sx + 1)),
      y0 = Math.max(0, Math.floor(cy - R * sy - 1)),
      y1 = Math.min(GS - 1, Math.ceil(cy + R * sy + 1));
    if (x0 > x1 || y0 > y1) return;
    drawn.push([x0, x1, y0, y1]);
    for (let py = y0; py <= y1; py++)
      for (let px = x0; px <= x1; px++) {
        const dx = (px + 0.5 - cx) / sx,
          dy = (py + 0.5 - cy) / sy,
          lx = (cos * dx - sin * dy) / a,
          ly = (sin * dx + cos * dy) / b,
          f = Math.sqrt(lx * lx + ly * ly) || 1e-6;
        const nx = ((lx / a) * cos + (ly / b) * sin) / (f * sx),
          ny = ((ly / b) * cos - (lx / a) * sin) / (f * sy),
          v = 255 * Math.min(1, Math.max(0, 0.5 + (1 - f) / Math.sqrt(nx * nx + ny * ny)));
        const o = py * GS + px;
        if (v > gmap[o]) gmap[o] = v;
      }
  }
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
  function normals(P, N = new Float32Array(P.length)) {
    N.fill(0);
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
      N[a] += nx;
      N[a + 1] += ny;
      N[a + 2] += nz;
      N[b] += nx;
      N[b + 1] += ny;
      N[b + 2] += nz;
      N[c] += nx;
      N[c + 1] += ny;
      N[c + 2] += nz;
    }
    for (let i = 0; i < N.length; i += 3) {
      const l = Math.sqrt(N[i] * N[i] + N[i + 1] * N[i + 1] + N[i + 2] * N[i + 2]) || 1;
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

  /* ---- the chain ----
     Every step keeps its last result and is worked out again only when one of its own values, or a step before it, has
     changed: turning one control then costs only the steps behind it. Nobody may write into the array a step returns. */
  const steps = {};
  function step(name, before, keys, make) {
    const key = before + '|' + keys.map((k) => V[k]).join();
    if (steps[name]?.key !== key) steps[name] = { key, out: make() };
    return steps[name];
  }
  const MASK = ['mask_ymin', 'mask_ymax', 'mask_falloff'];
  function cook() {
    const swirls = step(
      'swirls',
      '',
      [
        ...MASK,
        'base_on',
        'relief_gain',
        'relief_size',
        'swirl_twist',
        'swirl_wave_amp',
        'swirl_wave_freq',
        'swirl_wave_phase',
        'flow_amp',
        'flow_freq',
        'flow_seed',
      ],
      cookSwirls,
    );
    const { P, groove } = swirls.out;
    const holes = step(
      'holes',
      swirls.key,
      [
        'gaps_on',
        'gap_count',
        'gap_size',
        'gap_size_var',
        'gap_stretch',
        'gap_angle',
        'gap_angle_jit',
        'gap_grooves',
        'gap_seed',
      ],
      () => {
        cookHoles(P, groove, swirls.key);
        return {};
      },
    );
    const wall = step('wall', swirls.key, ['gaps_on', 'wall_thin'], () => cookWall(P));
    const arms = step(
      'arms',
      wall.key,
      [
        'arms_on',
        'arms_start',
        'arms_blend',
        'arms_stretch',
        'arms_spread',
        'arms_twist',
        'arms_thick',
        'arms_sway',
        'arms_sway_freq',
        'arms_var',
        'arms_seed',
      ],
      () => cookArms(wall.out, wall.key),
    );
    const end = step(
      'end',
      arms.key,
      [
        'helix_on',
        'twist_turns',
        'twist_bias',
        'taper_top',
        'bulge',
        'melt_on',
        'melt_smooth',
        'melt_dilate',
        'drip_amp',
        'drip_freq',
        'drip_stretch',
        'drip_seed',
        'radial_scale',
        'height_scale',
      ],
      () => cookEnd(arms.out, arms.key),
    );
    return { rest: swirls.out, holes: holes.out, P: end.out };
  }
  const bandMask = () => {
    const y0 = V.mask_ymin,
      y1 = V.mask_ymax,
      fo = Math.max(0.01, V.mask_falloff);
    return (y) => ss1(y0 - fo, y0, y) * (1 - ss1(y1, y1 + fo, y));
  };
  function cookSwirls() {
    const v = V,
      P = Float32Array.from(B);
    const y0 = v.mask_ymin,
      y1 = v.mask_ymax,
      M = bandMask();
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
    return { P, groove };
  }
  /* 1c gaps: scatter by groove density, cut in the unrolled (angle·R, y) plane */
  function cookHoles(P, groove, before) {
    const v = V;
    clearHoles();
    if (v.gaps_on && v.gap_count > 0) {
      const tri = IDX.length / 3;
      const cum = step('density', before, ['gap_grooves'], () => {
        const M = bandMask(),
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
        return cum;
      }).out;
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
        const st = Math.max(1e-3, v.gap_stretch),
          half = Math.PI * Rref,
          R = ps * Math.max(1, st);
        /* an opening on the seam shows on both sides of the map */
        for (const k of [-1, 0, 1]) {
          const u = cu + k * 2 * half;
          if (u >= -half - R && u <= half + R) drawHole(u, py, ps, ps * st, Math.cos(an), Math.sin(an));
        }
      }
    }
    gtex.needsUpdate = true;
  }
  function cookWall(P0) {
    if (!V.gaps_on || !V.wall_thin) return P0;
    const P = Float32Array.from(P0),
      M = bandMask(),
      Nn = normals(P);
    for (let i = 0; i < nv; i++) {
      const q = i * 3,
        m = M(P[q + 1]) * V.wall_thin;
      P[q] -= Nn[q] * m;
      P[q + 1] -= Nn[q + 1] * m;
      P[q + 2] -= Nn[q + 2] * m;
    }
    return P;
  }
  /* 2 arms: pieces above the zone start and their centre lines ... */
  function findArms(P) {
    const st = V.arms_start,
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
    return { arm, bc, L, NB, na };
  }
  /* ... then thickness/stretch/spread/twist/sway */
  function cookArms(P0, before) {
    const v = V;
    if (!v.arms_on) return P0;
    const { arm, bc, L, NB, na } = step('tendrils', before, ['arms_start'], () => findArms(P0)).out;
    const P = Float32Array.from(P0),
      st = v.arms_start,
      sd = v.arms_seed,
      bl = Math.max(0.1, v.arms_blend);
    const vary = (f, o) => Array.from({ length: na }, (_, a) => 1 + v.arms_var * (rnd(a * f + sd + o) - 0.5) * 2),
      K1 = vary(13.1, 0),
      K2 = vary(7.7, 3),
      K3 = vary(3.3, 9);
    for (let i = 0; i < nv; i++) {
      const a = arm[i];
      if (a < 0) continue;
      const q = i * 3;
      let x = P[q],
        y = P[q + 1],
        z = P[q + 2];
      const w = ss1(st, st + bl, y);
      if (w <= 0) continue;
      const k1 = K1[a],
        k2 = K2[a],
        k3 = K3[a];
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
      const r = v.arms_spread ? Math.sqrt(x * x + z * z) : 0;
      if (r > 1e-6) {
        const s = (v.arms_spread * k2 * hy * w) / r;
        x += x * s;
        z += z * s;
      }
      if (v.arms_twist) {
        const an = ((v.arms_twist * k3 * Math.PI) / 180) * t * w,
          ca = Math.cos(an),
          sa = Math.sin(an);
        [x, z] = [x * ca - z * sa, x * sa + z * ca];
      }
      if (v.arms_sway) {
        const sw = on3(a * 5.31 + sd, (P[q + 1] / 1000) * v.arms_sway_freq, 0, 2);
        x += sw[0] * v.arms_sway * t * w;
        z += sw[2] * v.arms_sway * t * w;
      }
      P[q] = x;
      P[q + 1] = y;
      P[q + 2] = z;
    }
    return P;
  }
  /* 3 helix twist + taper + bulge, 4 melt, then the placement: always written into the same array */
  let endP;
  function cookEnd(P0, before) {
    const v = V,
      M = bandMask();
    if (!endP || endP.length !== P0.length) endP = new Float32Array(P0.length);
    const P = endP;
    P.set(P0);
    if (v.helix_on) {
      /* mask, height and height to the power of the bias stay the same while the twist turns */
      const { m, h, hb } = step('heights', before, [...MASK, 'twist_bias'], () => {
        const [b0, b1] = bbox(P0),
          H = Math.max(1, b1 - b0),
          m = new Float64Array(nv),
          h = new Float64Array(nv),
          hb = new Float64Array(nv);
        for (let i = 0; i < nv; i++) {
          const y = P0[i * 3 + 1];
          m[i] = M(y);
          h[i] = (y - b0) / H;
          hb[i] = Math.pow(Math.max(0, h[i]), v.twist_bias) * m[i];
        }
        return { m, h, hb };
      }).out;
      const turn = 2 * Math.PI * v.twist_turns,
        flare = v.taper_top !== 1 || v.bulge;
      for (let i = 0; i < nv; i++) {
        const q = i * 3,
          an = turn * hb[i],
          sc = flare ? 1 + ((v.taper_top - 1) * h[i] + v.bulge * Math.sin(h[i] * Math.PI)) * m[i] : 1;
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
    if (v.radial_scale !== 1 || v.height_scale !== 1)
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
uniform float gapOn,perfOn,louvOn,latOn,latY,y0,y1,fo,by0,by1,rs,hs;
uniform float cellF,strutW,cellS,cellSeed,finN,finW,spN,spW,tilt,cage,strutR;
${ramp}
vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
void main(){
 vec3 p=vec3(vP.x/rs,vP.y/hs,vP.z/rs);float m=smoothstep(y0-fo,y0,p.y)*(1.-smoothstep(y1,y1+fo,p.y));
 /* every cut returns a signed value (<0 keep, >0 cut). Edges are antialiased in screen space, rims are a constant ~2 px,
    and patterns finer than the screen can resolve fade to shading instead of shredding into noise. */
 float cov=1.,rim=0.,shade=0.;
 if(gapOn>.5){vec2 gu=vec2(atan(vR.z,vR.x)/6.2831853+.5,(vR.y+60.)/960.);float g=0.;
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
 if(latOn>.5&&vP.y<latY)discard;
 if(cov<.02)discard;
 vec3 n=normalize(vN);vec3 v=normalize(vV);
 /* a cut exposes the inside of the wall: draw it as a flat solid section, so holes read as cuts through material */
 if(!gl_FrontFacing){float sh=.85+.15*dot(-n,normalize(vec3(-.45,.65,.6)));gl_FragColor=vec4(vec3(.16,.11,.42)*sh,cov);return;}
 float dd=dot(n,normalize(vec3(-.45,.65,.6)))*.5+.5,ff=pow(max(dot(n,v),0.),.7);
 vec3 col=ramp(clamp(dd*.85+ff*.3-.2,0.,1.));col*=1.-.45*shade;col=mix(col,vec3(.05,.03,.16),rim*.8);
 gl_FragColor=vec4(col,cov);}`;
  const U = { gmask: { value: gtex } };
  for (const k of 'gapOn perfOn louvOn latOn latY y0 y1 fo by0 by1 rs hs cellF strutW cellS cellSeed finN finW spN spW tilt cage strutR'.split(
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
  /* the height the cage reaches, in mm on the finished sleeve */
  const latticeTop = (b0, b1) => (V.lattice_top >= 1 ? 1e6 : b0 + (b1 - b0) * V.lattice_top);
  const cylG = new THREE.CylinderGeometry(1, 1, 1, 7, 1, true),
    sphG = new THREE.SphereGeometry(1, ...(light ? [6, 4] : [8, 6]));
  /* on screen the joints are about two pixels wide and need fewer faces; the STL takes the round ones */
  const dotG = new THREE.SphereGeometry(1, 6, 4);
  let struts = null,
    joints = null;
  /* the same two sets of instances are filled again at every change, and only grow */
  function instances(old, geometry, stl, n) {
    let im = old;
    if (!im || im.instanceMatrix.count < n) {
      if (im) {
        scene.remove(im);
        im.dispose();
      }
      im = new THREE.InstancedMesh(geometry, strutMat, Math.ceil(n * 1.3));
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      im.userData.stl = stl;
      scene.add(im);
    }
    im.count = n;
    im.visible = n > 0;
    im.instanceMatrix.clearUpdateRanges();
    im.instanceMatrix.addUpdateRange(0, n * 16);
    im.instanceMatrix.needsUpdate = true;
    return im;
  }
  function buildLattice(P) {
    for (const im of [struts, joints]) if (im) im.visible = !!(im.count = 0);
    if (!V.lattice_on) return;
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
        r = Math.sqrt(x * x + z * z);
      const ti = ((Math.floor(((Math.atan2(z, x) + Math.PI) / (2 * Math.PI)) * TB) % TB) + TB) % TB,
        yi = Math.floor((y - b0) / YS),
        o = yi * TB + ti;
      if (r > map[o]) map[o] = r;
    }
    const at = (t, y) => map[y * TB + (((t % TB) + TB) % TB)];
    /* bins without a vertex take the mean of their neighbours, six rounds outwards */
    let empty = [];
    for (let o = 0; o < map.length; o++) if (!map[o]) empty.push(o);
    for (let pass = 0; pass < 6 && empty.length; pass++) {
      const left = [],
        found = [];
      for (const o of empty) {
        const t = o % TB,
          y = (o - t) / TB;
        let s = 0,
          n = 0;
        for (let k = 0; k < 6; k++) {
          const yy = k === 2 ? y + 1 : k === 3 ? y - 1 : y;
          if (yy < 0 || yy >= YB) continue;
          const v = at(k === 0 ? t + 1 : k === 1 ? t - 1 : k === 4 ? t + 2 : k === 5 ? t - 2 : t, yy);
          if (v) {
            s += v;
            n++;
          }
        }
        if (n) found.push(o, s / n);
        else left.push(o);
      }
      for (let k = 0; k < found.length; k += 2) map[found[k]] = found[k + 1];
      empty = left;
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
    const ya = b0 + 1,
      /* one row into the wall above, so the two hold together */
      yb = Math.min(b1 - 1, latticeTop(b0, b1) + dy),
      rows = Math.max(0, Math.floor((yb - ya) / dy) + 1);
    /* one node per angle and row, a missing one has no radius; then a strut to the next in the row and two up to the next row */
    const X = new Float64Array(rows * nC),
      Z = new Float64Array(rows * nC),
      has = new Uint8Array(rows * nC),
      sr = V.strut_r;
    let nj = 0,
      ns = 0;
    for (let j = 0; j < rows; j++) {
      const yi = Math.min(YB - 1, Math.max(0, Math.round((ya + j * dy - b0) / YS)));
      for (let i = 0; i < nC; i++) {
        const th = ((i + (j & 1) * 0.5) / nC) * 2 * Math.PI - Math.PI,
          r = at(Math.floor(((th + Math.PI) / (2 * Math.PI)) * TB), yi),
          o = j * nC + i;
        if (r <= 1) continue;
        has[o] = 1;
        nj++;
        X[o] = r * Math.cos(th);
        Z[o] = r * Math.sin(th);
      }
    }
    if (!nj) return;
    struts = instances(struts, cylG, cylG, nj * 3);
    joints = instances(joints, dotG, sphG, nj);
    const A = struts.instanceMatrix.array,
      J = joints.instanceMatrix.array,
      jr = sr * 1.2;
    /* a cylinder that stood upright, tipped the shortest way into the line from a to b */
    const strut = (a, b, y, up) => {
      if (!has[b]) return;
      let dx = X[b] - X[a],
        dz = Z[b] - Z[a];
      const L = Math.sqrt(dx * dx + up * up + dz * dz),
        c = up / L,
        o = ns++ * 16;
      dx /= L;
      dz /= L;
      const k = 1 / (1 + c);
      A[o] = (c + k * dz * dz) * sr;
      A[o + 1] = -dx * sr;
      A[o + 2] = -k * dx * dz * sr;
      A[o + 3] = 0;
      A[o + 4] = dx * L;
      A[o + 5] = c * L;
      A[o + 6] = dz * L;
      A[o + 7] = 0;
      A[o + 8] = -k * dx * dz * sr;
      A[o + 9] = -dz * sr;
      A[o + 10] = (c + k * dx * dx) * sr;
      A[o + 11] = 0;
      A[o + 12] = (X[a] + X[b]) / 2;
      A[o + 13] = y + up / 2;
      A[o + 14] = (Z[a] + Z[b]) / 2;
      A[o + 15] = 1;
    };
    let q = 0;
    for (let j = 0; j < rows; j++) {
      const y = ya + j * dy,
        side = j & 1 ? 1 : -1;
      for (let i = 0; i < nC; i++) {
        const o = j * nC + i;
        if (!has[o]) continue;
        J.fill(0, q, q + 16);
        J[q] = J[q + 5] = J[q + 10] = jr;
        J[q + 12] = X[o];
        J[q + 13] = y;
        J[q + 14] = Z[o];
        J[q + 15] = 1;
        q += 16;
        strut(o, j * nC + ((i + 1) % nC), y, 0);
        if (j + 1 < rows) {
          strut(o, o + nC, y, dy);
          strut(o, (j + 1) * nC + ((i + side + nC) % nC), y, dy);
        }
      }
    }
    struts.count = ns;
    struts.visible = ns > 0;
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
    framed = false,
    shown = {},
    size = '';
  function req() {
    dirty = true;
  }
  function apply() {
    if (!geo) return;
    const { rest, P } = cook();
    /* only what changed goes to the graphics chip */
    if (shown.rest !== rest) {
      restA.set(rest.P);
      geo.attributes.rest.needsUpdate = true;
      shown.rest = rest;
    }
    const moved = shown.key !== steps.end.key;
    if (moved) {
      geo.attributes.position.array.set(P);
      geo.attributes.position.needsUpdate = true;
      normals(P, geo.attributes.normal.array);
      geo.attributes.normal.needsUpdate = true;
      shown.key = steps.end.key;
      shown.box = bbox(P);
      let w = 0;
      for (let i = 0; i < P.length; i += 3) w = Math.max(w, P[i] * P[i] + P[i + 2] * P[i + 2]);
      shown.w = Math.sqrt(w);
    }
    const cage = ['lattice_on', 'lattice_top', 'cage_cell', 'strut_r'].map((k) => V[k]).join();
    if (moved || shown.cage !== cage) buildLattice(P);
    shown.cage = cage;
    const [b0, b1] = shown.box,
      w = shown.w;
    U.gapOn.value = V.gaps_on;
    U.perfOn.value = V.perf_on;
    U.louvOn.value = V.louv_on;
    U.latOn.value = V.lattice_on;
    U.latY.value = latticeTop(b0, b1);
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
    const now = `<b>${Math.round(b1 - b0)} mm</b>${tr('tall')} · Ø ${Math.round(w * 2)} mm`;
    if (now !== size) stat.innerHTML = size = now;
    const mid = (b1 + b0) / 2;
    if (!framed) {
      framed = true;
      const d = 1.12 * (TALLEST / 2 / Math.tan(THREE.MathUtils.degToRad(13)));
      cam.position.set(d * 0.3, mid + d * 0.12, d * 0.95);
      ctl.target.set(0, mid, 0);
      ctl.update();
    } else {
      const dy = mid - ctl.target.y;
      ctl.target.y += dy;
      cam.position.y += dy;
      ctl.update();
    }
  }
  /* room for the longest tendrils, in mm */
  const TALLEST = 860;
  function load() {
    view.classList.add('is-busy');
    loadModel('hi/final')
      .then((g) => {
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
        geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
        for (const k of ['position', 'normal']) geo.attributes[k].setUsage(THREE.DynamicDrawUsage);
        geo.setIndex(new THREE.BufferAttribute(IDX, 1));
        if (!mesh) {
          mesh = new THREE.Mesh(geo, mkMat);
          mesh.frustumCulled = false;
          scene.add(mesh);
        } else mesh.geometry = geo;
        view.classList.add('is-ready');
        apply();
        view.classList.remove('is-busy');
      })
      .catch(() => {
        view.querySelector('.tx-load').textContent = tr('The base mesh could not be loaded');
        view.classList.remove('is-busy');
      });
  }
  /* ---- export STL: the cooked sleeve as it stands, in millimetres ---- */
  const fr1 = (x) => x - Math.floor(x);
  const h2 = (x, y) => [fr1(Math.sin(x * 127.1 + y * 311.7) * 43758.5453), fr1(Math.sin(x * 269.5 + y * 183.3) * 43758.5453)];
  function keepTri(cx, cy, cz, rx, ry, rz, gimg, latY) {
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
        v = (ry + 60) / 960;
      const ix = Math.min(GS - 1, Math.max(0, Math.floor(u * GS))),
        iy = Math.min(GS - 1, Math.max(0, Math.floor(v * GS)));
      if (gimg[iy * GS + ix] > 127) return false;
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
    if (V.lattice_on && cy < latY) return false;
    return true;
  }
  function buildSTL() {
    const P = geo.attributes.position.array,
      R = restA,
      /* room for every triangle at once: a list that grows is copied again and again */
      tris = new Float64Array(
        IDX.length * 3 + [struts, joints].reduce((s, im) => s + (im ? im.count * im.userData.stl.index.count * 3 : 0), 0),
      );
    let nt = 0;
    const latY = latticeTop(...bbox(P));
    const gimg = V.gaps_on ? gmap : null;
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
          latY,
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
      const g = im.userData.stl,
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
    btn.textContent = tr('building…');
    await new Promise((r) => setTimeout(r, 30));
    const { buf, n } = buildSTL(),
      url = URL.createObjectURL(new Blob([buf], { type: 'model/stl' })),
      a = document.createElement('a');
    a.href = url;
    a.download = `torxa_sleeve.stl`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    btn.textContent = tr('exported · # triangles').replace('#', n.toLocaleString(locale));
    setTimeout(() => {
      btn.textContent = label;
    }, 2600);
  });

  stage.add({
    canvas,
    near: load,
    ready: () => !!mesh,
    draw(renderer, w, h, now, dt) {
      if (roll && mesh) rolling(dt);
      if (dirty && mesh) {
        dirty = false;
        apply();
      }
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      ctl.update(light ? dt / 1000 : null);
      renderer.render(scene, cam);
    },
  });
}
