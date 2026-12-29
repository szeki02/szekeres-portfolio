// Development cycle of Design Studio V (Building "O"), animated from the ten geometry development models in the
// Rhino file. Every object is a "track" with a birth and a death stage; one timeline value u ∈ [0, 9] drives all
// of it on the GPU. The look follows the project's renders rather than physical light: paper-stucco ground with a
// dot grid, mint streets, navy shadows, hatched ETFE. Patterns are projected along the renders' own axonometric
// view, so from the opening angle they lie exactly as they do on the sheets.
import * as THREE from 'three';
import { thin, follow } from './moves.js';
import { light, release, bytes, fromBase64 } from './device.js';
import { createView } from './touch-view.js';

const PER_ROW = 64, TEXELS = 4;
const HOME = { az: 3.9086, el: 0.6533 };            // the renders' camera, fitted to the model
const FRAME = { w: 94.7, h: 67.6, r: 5.8, u: 1.9 }; // metres on screen that the renders show, and their centre

// how a piece comes and goes (mirrored in the shader)
const K = { none: 0, fade: 1, drop: 2, grow: 3, sink: 4, lift: 5, spread: 6, part: 7 };

const VERT = /* glsl */`
uniform sampler2D uTracks;
uniform float uTime;
attribute vec4 aSpot;   // where the point is, in the model's own small steps, and its track
uniform vec3 uLo, uStep;
varying vec3 vRest;
varying vec2 vSweep;    // x: where the changeover front stands (metres across the sheet), y: 1 arriving, -1 leaving
varying float vSpread;  // metres from the building this surface has spread to
varying float vAge;
vec4 trk(int k) {
  int id = int(aSpot.w + 0.5);
  return texelFetch(uTracks, ivec2((id % ${PER_ROW}) * ${TEXELS} + k, id / ${PER_ROW}), 0);
}
vec3 cycle(vec3 p) {
  vec4 a = trk(0), b = trk(1), c = trk(2), e = trk(3);
  vSweep = vec2(0.0); vSpread = 1e4; vAge = a.w < 0.5 ? 99.0 : uTime - a.w; vRest = p;
  vec3 pivot = vec3(a.x, a.y - b.y * 0.5, a.z);
  float born = a.w, dies = b.w, sc = 1.0;
  vec3 off = vec3(0.0);
  if (born > 0.5) {
    float lp = uTime - (born - 1.0);
    if (lp < 1.0) {
      float x = clamp((lp - c.z) / e.x, 0.0, 1.0);
      int k = int(c.x + 0.5);
      if (x <= 0.0) return pivot;
      float q = 1.0 - pow(1.0 - x, 3.0);
      if (k == 1) vSweep = vec2(mix(-34.0, 36.0, x), 1.0);
      else if (k == 2) { off.y = 7.0 * (1.0 - q); sc = min(1.0, x * 4.0); }
      else if (k == 3) sc = q;
      else if (k == 7) {   // a bay cut from the strip: it stands where the strip stood, then rises to its own height
        off.y = -e.z * (1.0 - smoothstep(e.z * 1.6, e.z * 1.6 + 0.5, x));
        vAge = mix(e.w, lp - 1.0, x);
      }
      else if (k == 6) vSpread = mix(6.0, 78.0, x * x * (3.0 - 2.0 * x));
    }
  }
  if (dies < 8.5) {
    float lp = uTime - dies;
    if (lp >= 1.0) return pivot;
    if (lp > 0.0) {
      float x = clamp((lp - c.w) / e.y, 0.0, 1.0);
      if (x >= 1.0) return pivot;
      int k = int(c.y + 0.5);
      if (k == 4) off.y = -(b.y + 0.4) * x * x * (3.0 - 2.0 * x);
      else if (k == 5) { off.y = 5.0 * x * x; sc = 1.0 - x * x * x; }
      else if (k == 3) sc = 1.0 - x * x;
      else if (k == 1) vSweep = vec2(mix(-34.0, 36.0, x), -1.0);
    }
  }
  return (p - pivot) * sc + pivot + off;
}
`;
const CUT = /* glsl */`
varying vec3 vRest;
varying vec2 vSweep;
varying float vSpread;
uniform vec3 uR;
// a changeover passes across the building as one straight front: the old on one side, the new on the other
void cut() {
  if (vSweep.y != 0.0 && (dot(vRest, uR) - vSweep.x) * vSweep.y > 0.0) discard;
  if (length(vRest.xz) > vSpread) discard;
}
`;

const c3 = (r, g, b) => new THREE.Vector3(r / 255, g / 255, b / 255);
const VIVID = [255, 107, 47];
// per material: colour once settled, colour when new, and flags. Values are sampled from the renders
const LOOK = {
  dome: { c: [152, 152, 158] },
  ground: { c: [238, 234, 229], paper: 1, dots: 1 },
  ground2: { c: [238, 234, 229], paper: 1, dots: 1 },
  green: { c: [189, 219, 194] },
  path: { c: [221, 122, 86], fresh: VIVID },
  pitch: { c: [241, 109, 92] },
  court: { c: [224, 125, 86] },
  lines: { c: [196, 214, 190] },
  sport: { c: [112, 116, 128] },
  tower: { c: [172, 172, 180], shade: 0.06 },
  wall: { c: [222, 218, 212], paper: 1, shade: 1 },
  canopy: { c: [240, 208, 188], fresh: VIVID, shade: 0.4 },
  volume: { c: [226, 142, 82], fresh: VIVID, grain: 1 },
  etfe: { c: [243, 230, 244], hatch: 1, shade: 0.5 },
  steel: { c: [240, 62, 28], flat: 1 },
  frame: { c: [172, 173, 180], shade: 0.8 },
  glass: { c: [58, 68, 98] },
  garden: { c: [150, 150, 158] },
  fence: { c: [245, 92, 32], grain: 1 },
  lamp: { c: [176, 180, 192] },
};

function rng(seed) {
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const SWEEP = { x: Math.cos(HOME.az), z: -Math.sin(HOME.az) };

// Study 1 to study 2: the two continuous pre-roofs are cut at five joints into four bays, and the bays step up.
// Heights and joints as modelled (Rhino metres; the model's origin on the site is x 258, y 6).
const CUTS = { leg: 2, at: 0.5, joints: [-7, -1.6, 3.8, 9.2, 14.75], rise: [0.3, 0.2, 0.1, 0] };
const bayRise = (y) => { const k = CUTS.joints.findIndex((j, i) => y >= j - 0.3 * (i === 0) && y < (CUTS.joints[i + 1] ?? -1e9)); return k < 0 ? (y < -7 ? 0.3 : 0) : CUTS.rise[k]; };

// when each piece moves within its transition: [in kind, delay, duration, out kind, delay, duration]
function choreograph(name, t, rand) {
  const [, b, d, cx, cy, cz, sx, sy, sz] = t;
  const r = rand(), low = Math.min(1, Math.max(0, (cy - sy / 2 + 1) / 9));   // 0 at the ground, 1 at the roof
  const over = Math.min(1, Math.max(0, (cx * SWEEP.x + cz * SWEEP.z + 24) / 48));   // when the front reaches it
  const swap = [K.fade, 0.1, 0.8];
  let i = swap, o = swap;
  if (name === 'volume') { if (b < 7 && b !== 6) i = [K.grow, 0.3 + r * 0.3, 0.4]; else i = [K.grow, 0.2 + over * 0.45 + r * 0.05, 0.3]; }
  else if (name === 'canopy') { i = [K.drop, low * 0.3 + r * 0.25, 0.45]; o = [K.lift, r * 0.35, 0.5];
    if (b === CUTS.leg + 1) i = [K.part, CUTS.at, 0.45, bayRise(6 - cz), cy > 5 ? CUTS.at : 2];
    if (d === CUTS.leg) o = [K.none, CUTS.at - 0.001, 0.001];
  }
  else if (name === 'steel') i = [K.grow, 0.12 + over * 0.55 + low * 0.08 + (Math.max(sx, sy, sz) < 1 ? 0.06 : 0) + r * 0.03, 0.16];
  else if (name === 'etfe') i = [K.grow, 0.22 + over * 0.55 + r * 0.05, 0.16];   // the cushions inflate once their frame stands
  else if (name === 'path') i = [K.spread, 0.05, 0.9];
  else if (name === 'ground2') i = [K.spread, 0.0, 0.7];
  else if (name === 'court') i = [K.spread, 0.2, 0.6];
  else if (name === 'lines') i = [K.grow, 0.62 + r * 0.12, 0.25];
  else if (name === 'pitch') o = [K.none, 0.9, 0.1];   // the new ground has covered it by then
  else if (name === 'sport' || name === 'garden' || name === 'lamp') { i = [K.drop, (name === 'sport' ? 0.6 : 0.5) + r * 0.2, 0.25]; o = [K.lift, 0.05 + r * 0.2, 0.3]; }
  else if (name === 'fence') o = [K.sink, Math.min(1, Math.max(0, (cz + 40) / 80)) * 0.6, 0.35];   // panel after panel
  return [i, o];
}

// What a moving piece sounds like, and how many of its kind are heard in one transition: thousands of steel bars
// come as a trickle that follows the scroll. Pieces under a passing front have no sound of their own.
const VOICE = { fence: ['fence', 18], canopy: ['board', 14], volume: ['block', 10], steel: ['steel', 40], etfe: ['puff', 12], sport: ['tick', 14], garden: ['tick', 8], lamp: ['tick', 4], lines: ['pencil', 7] };
// when in its movement a piece is heard: a drop as it lands, the others on their way
const HEARD = { [K.drop]: 0.65, [K.grow]: 0.3, [K.sink]: 0.6, [K.lift]: 0.2 };
// the straight fronts, the spreading paths and the court: [from, to] on the timeline
const SWEEPS = [[5.1, 5.9], [6.05, 6.95], [7.1, 7.9], [8.05, 8.8]].map(([a, b]) => ['brush', a, b, 1]);

// every sound of the cycle in order: { u, voice, pan }
function score(tracks, classes, moves) {
  const groups = {};
  tracks.forEach((t, i) => {
    const name = classes[t[0]];
    if (!VOICE[name]) return;
    const pan = Math.max(-0.6, Math.min(0.6, (t[3] * SWEEP.x + t[5] * SWEEP.z) / 60));
    moves[i].forEach(([kind, delay, dur, rise], leaving) => {
      if (leaving ? t[2] > 8 : !t[1]) return;   // there from the start, or to the end
      const x = kind === K.part ? (rise ? rise * 1.6 + 0.5 : 0) : HEARD[kind];
      if (!x) return;
      const leg = leaving ? t[2] : t[1] - 1;
      (groups[`${name} ${leg} ${leaving}`] ||= []).push({ u: leg + Math.min(delay, 1 - dur) + dur * x, voice: VOICE[name][0], pan });
    });
  });
  groups.cuts = CUTS.joints.map((y, j) => ({ u: CUTS.leg + 0.08 + j * 0.045, voice: 'pencil', pan: 0 }));
  groups.vectors = ARRIVALS.map((_, k) => ({ u: VECTORS.grow + k * VECTORS.step + 0.05, voice: 'pencil', pan: 0 }));
  return thin(groups, (key) => (key === 'cuts' || key === 'vectors' ? 99 : VOICE[key.split(' ')[0]][1]));
}

// the cutting planes, as dashed drafting lines: over each pre-roof, out past its edge and down to the ground
function cutLines(shared) {
  const P = [], Q = [], D = [], J = [], X = [];
  const seg = (a, b, d0, d1, j, lift) => {
    const n = P.length / 3;
    for (const [end, side] of [[0, -1], [0, 1], [1, -1], [1, 1]]) {
      P.push(...(end ? b : a)); Q.push(...(end ? a : b)); D.push(end ? d1 : d0, end ? -side : side); J.push(j, lift[end]);
    }
    X.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
  };
  CUTS.joints.forEach((y, j) => {
    const lift = j === 0 ? CUTS.rise[0] : CUTS.rise[j - 1];   // the line rides on the higher of its two neighbours
    const pt = (t, z) => [245.6 + 0.0233 * (y - 3.75) - t - 258, z, 6 - y + 0.0233 * t];
    for (const z of [3.3, 0]) {
      seg(pt(0, 3.69 + z), pt(1.9, 3.38 + z), 0, 1.9, j, [lift, lift]);
      seg(pt(1.9, 3.38 + z), pt(3.1, 3.38 + z), 1.9, 3.1, j, [lift, lift]);
    }
    seg(pt(3.1, 6.68), pt(3.1, 0), 3.1, 9.8, j, [lift, 0]);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aOther', new THREE.Float32BufferAttribute(Q, 3));
  g.setAttribute('aD', new THREE.Float32BufferAttribute(D, 2));
  g.setAttribute('aJ', new THREE.Float32BufferAttribute(J, 2));
  g.setIndex(X);
  const m = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
    uniforms: { uTime: shared.uTime, uRes: { value: new THREE.Vector2(1, 1) }, uPx: { value: 1 }, uPen: { value: 1.8 } },
    vertexShader: `
      attribute vec3 aOther; attribute vec2 aD; attribute vec2 aJ;
      uniform float uTime; uniform vec2 uRes; uniform float uPx; uniform float uPen;
      varying float vD; varying float vJ;
      void main() {
        float x = clamp((uTime - ${CUTS.leg}.0 - ${CUTS.at}) / 0.45, 0.0, 1.0);
        float up = aJ.y * smoothstep(aJ.y * 1.6, aJ.y * 1.6 + 0.5, x);
        vec4 a = projectionMatrix * viewMatrix * vec4(position + vec3(0.0, up, 0.0), 1.0);
        vec4 b = projectionMatrix * viewMatrix * vec4(aOther + vec3(0.0, up, 0.0), 1.0);
        vec2 t = normalize((b.xy - a.xy) * uRes);
        a.xy += vec2(-t.y, t.x) * aD.y * uPx * uPen / uRes;
        a.z -= 0.0012;
        vD = aD.x; vJ = aJ.x;
        gl_Position = a;
      }`,
    fragmentShader: `
      uniform float uTime; uniform float uPx; uniform float uPen; varying float vD; varying float vJ;
      void main() {
        float lp = uTime - ${CUTS.leg}.0;
        float reach = 9.9 * smoothstep(0.0, 1.0, (lp - 0.04 - vJ * 0.045) / 0.24);   // drawn joint after joint
        if (vD > reach) discard;
        float period = max(0.62, fwidth(vD) * uPx * uPen * 4.7);
        if (fract(vD / period) > 0.62) discard;
        gl_FragColor = vec4(0.10, 0.14, 0.33, 1.0 - smoothstep(1.06, 1.35, lp));
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false; mesh.renderOrder = 5;
  return mesh;
}

// Where people come from, as vectors on the ground towards the three entrances. From the commuter simulation: its 516
// daily arrivals at Building O, grouped by the street they come along (Veszprem_Commuters/rhino/sim_data.json, trips of
// agents with b = 7), turned onto this model (plan right is -z, plan up is -x; plan up lies 43.6 degrees west of north). The simulation knows one door only, so which
// entrance each street leads to follows the routes drawn on the site plan. Each bends the
// way the pedestrian path of the next stage does: the four points of a Bézier curve, in model metres (x, z).
const ARRIVALS = [
  { n: 176, way: [[-40.5, -36.5], [-32, -33.5], [-24.5, -28.5], [-18.2, -17.9]] },   // B: Wartha Vince street, from the north
  { n: 92, way: [[-45, -26.5], [-36, -25], [-26, -23], [-20.3, -13.2]] },   // B: the campus path beside it
  { n: 45, way: [[-27.5, 43], [-22.5, 35], [-17, 29], [-17.4, 16.8]] },   // C: from the campus
  { n: 122, way: [[34, -41.5], [30, -35], [20.5, -32], [18.9, -19.8]] },   // A: the road from the east
  { n: 70, way: [[47, -18], [36, -20.5], [25.5, -24], [21.9, -15.6]] },   // A: the street from the south
  { n: 11, way: [[24, 44], [26.5, 24], [30.5, 1], [23.4, -7.2]] },   // A: the road from the south-west
];
const VECTORS = { grow: 5.2, step: 0.05, take: 0.4, fade: [6.25, 6.75], wide: 0.02, y: 0.45 };

function arrivals(shared) {
  const P = [], S = [], W = [], X = [], PIECES = 28;
  ARRIVALS.forEach(({ n, way }, k) => {
    const at = (t) => [0, 1].map((i) => (1 - t) ** 3 * way[0][i] + 3 * (1 - t) ** 2 * t * way[1][i] + 3 * (1 - t) * t * t * way[2][i] + t ** 3 * way[3][i]);
    let len = 0;
    for (let i = 0; i < 40; i++) { const a = at(i / 40), b = at((i + 1) / 40); len += Math.hypot(b[0] - a[0], b[1] - a[1]); }
    const w = Math.max(0.42, n * VECTORS.wide) / 2, head = w * 1.35 + 0.8, tip = head * 1.35;   // half the head's width, and its length
    const put = (along, side, end) => {
      P.push(way[0][0], VECTORS.y, way[0][1], way[1][0], way[1][1]); W.push(...way[2], ...way[3]); S.push(along, side, end, k, tip, len);
      return S.length / 6 - 1;
    };
    for (let i = 0; i <= PIECES; i++) {
      const a = put(i / PIECES, -w, 0);
      put(i / PIECES, w, 0);
      if (i) X.push(a - 2, a - 1, a, a, a - 1, a + 1);
    }
    X.push(put(1, -head, 0), put(1, head, 0), put(1, 0, 1));
  });
  const g = new THREE.BufferGeometry();
  const from = new THREE.InterleavedBuffer(new Float32Array(P), 5), spot = new THREE.InterleavedBuffer(new Float32Array(S), 6);
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(from, 3, 0));   // the tail
  g.setAttribute('aBend', new THREE.InterleavedBufferAttribute(from, 2, 3));      // the first bend
  g.setAttribute('aWay', new THREE.Float32BufferAttribute(W, 4));                 // the second bend and the head
  g.setAttribute('aSpot', new THREE.InterleavedBufferAttribute(spot, 4, 0));      // share of the shaft, metres across, 1 at the tip, which vector
  g.setAttribute('aSize', new THREE.InterleavedBufferAttribute(spot, 2, 4));      // length of the arrowhead and of the whole
  g.setIndex(X);
  const m = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
    uniforms: { uTime: shared.uTime },
    vertexShader: `
      attribute vec4 aSpot; attribute vec4 aWay; attribute vec2 aBend; attribute vec2 aSize;
      uniform float uTime;
      vec2 way(float t) {
        float s = 1.0 - t;
        return s * s * s * position.xz + 3.0 * s * s * t * aBend + 3.0 * s * t * t * aWay.xy + t * t * t * aWay.zw;
      }
      void main() {
        float x = clamp((uTime - ${VECTORS.grow} - aSpot.w * ${VECTORS.step}) / ${VECTORS.take}, 0.0, 1.0);
        float reach = (1.0 - pow(1.0 - x, 3.0)) * (1.0 - aSize.x / aSize.y);   // where the arrowhead sits by now
        float t = aSpot.x * reach;
        vec2 d = normalize(way(t + 0.02) - way(t - 0.02));
        vec2 p = way(t) + d * aSpot.z * aSize.x + vec2(-d.y, d.x) * aSpot.y * smoothstep(0.0, 0.12, x);
        gl_Position = projectionMatrix * viewMatrix * vec4(p.x, position.y, p.y, 1.0);
        gl_Position.z -= 0.014;   // over the streets, which rise towards the south; still behind the building
      }`,
    fragmentShader: `
      uniform float uTime;
      void main() { gl_FragColor = vec4(0.72, 0.16, 0.56, 1.0 - smoothstep(${VECTORS.fade[0]}, ${VECTORS.fade[1]}, uTime)); }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false; mesh.renderOrder = 4;
  return mesh;
}

export function createDevCycle(canvas, { mobile = false, sound = null } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;   // colours are written exactly as sampled
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;   // the sun stands still: shadows are redrawn only while pieces move
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
  const basis = (az, el) => {
    const R = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az));
    const F = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    return { R, F, U: new THREE.Vector3().crossVectors(F, R) };
  };
  const home = basis(HOME.az, HOME.el);
  const target = home.R.clone().multiplyScalar(FRAME.r).addScaledVector(home.U, FRAME.u);

  // the sun stands to the right of the opening view, about 54 degrees up, as in the renders
  const sunDir = home.R.clone().multiplyScalar(Math.cos(0.94)).add(new THREE.Vector3(0, Math.sin(0.94), 0)).normalize();
  const sun = new THREE.DirectionalLight('#ffffff', 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mobile ? 2048 : 4096, mobile ? 2048 : 4096);
  sun.shadow.bias = -0.0005;
  sun.position.copy(sunDir).multiplyScalar(110);
  Object.assign(sun.shadow.camera, { left: -66, right: 66, top: 66, bottom: -66, near: 20, far: 210 });
  scene.add(sun, sun.target);

  const paper = new THREE.TextureLoader().load('assets/img/ds5-tex-paper.png');
  paper.wrapS = paper.wrapT = THREE.RepeatWrapping;
  paper.anisotropy = 8;
  const shared = {
    uTracks: { value: null }, uTime: { value: 0 }, tPaper: { value: paper }, uSun: { value: sunDir },
    uLo: { value: new THREE.Vector3() }, uStep: { value: new THREE.Vector3() },
    uR: { value: home.R }, uU: { value: home.U }, uEye: { value: new THREE.Vector3() },
  };
  const view = createView();
  // upright screens open on the building, draw back for the commuters' vectors and again for the new paths and court
  const WHOLE = { z: 1, x: 0, y: 0 };
  const ease = (u, a, b) => { const k = Math.min(1, Math.max(0, (u - a) / (b - a))); return k * k * (3 - 2 * k); };
  const framing = (u) => {
    if (state.w >= state.h) return WHOLE;
    const near = 1 - ease(u, 4.5, 5.2), far = ease(u, 6.6, 8.2);
    return { z: 1.22 + 0.28 * near - 0.14 * far, x: -0.03 - 0.02 * near + 0.03 * far, y: -0.045 - 0.03 * near + 0.015 * far };
  };
  const state = { u: 0, uT: 0, active: false, ready: false, w: 1, h: 1, az: 0, azT: 0, drag: false };

  let drawn = false, asleep = false, sounds = [];
  const play = sound && follow(sound, SWEEPS, 6, 1.5);

  const cuts = cutLines(shared), vectors = arrivals(shared);
  const depthMat = new THREE.ShaderMaterial({
    uniforms: shared, side: THREE.DoubleSide,
    vertexShader: VERT + 'void main() { gl_Position = projectionMatrix * viewMatrix * vec4(cycle(uLo + aSpot.xyz * uStep), 1.0); }',
    fragmentShader: CUT + '\n#include <packing>\nvoid main() { cut(); gl_FragColor = packDepthToRGBA(gl_FragCoord.z); }',
  });

  function material(name, rank) {
    const L = LOOK[name];
    const def = {};
    ['paper', 'dots', 'hatch', 'grain', 'flat', 'fresh'].forEach((k) => { if (L[k]) def['F_' + k.toUpperCase()] = 1; });
    if (['pitch', 'garden', 'volume', 'path', 'fence'].includes(name)) def['F_' + name.toUpperCase()] = 1;
    const m = new THREE.ShaderMaterial({
      defines: def, lights: true, side: THREE.DoubleSide,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), uCol: { value: c3(...L.c) }, uFresh: { value: c3(...(L.fresh || L.c)) }, uShade: { value: L.shade || 0 }, uRank: { value: rank } },
      vertexShader: `#include <common>\n#include <shadowmap_pars_vertex>\n${VERT}
        varying vec3 vPos;
        uniform float uRank;
        void main() {
          vec3 transformed = cycle(uLo + aSpot.xyz * uStep);
          vPos = transformed;
          vec3 transformedNormal = vec3(0.0, 1.0, 0.0);
          vec4 worldPosition = vec4(transformed, 1.0);
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
          gl_Position.z -= uRank * 0.0006;   // plates of the site: the later layer wins
          #include <shadowmap_vertex>
        }`,
      fragmentShader: `#include <common>\n#include <packing>\n#include <lights_pars_begin>\n#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>\n${CUT}
        varying vec3 vPos;
        varying float vAge;
        uniform vec3 uCol, uFresh, uSun, uU, uEye;
        uniform float uShade, uTime;
        uniform sampler2D tPaper;
        void main() {
          cut();
          vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
          if (dot(n, uEye) < 0.0) n = -n;
          vec3 col = uCol;
          #ifdef F_FRESH
            // vivid while it is the stage's news, settled once the next one begins
            #ifdef F_VOLUME
              col = mix(uFresh, uCol, smoothstep(6.15, 6.9, uTime));
            #elif defined(F_PATH)
              col = mix(uFresh, mix(vec3(0.84, 0.463, 0.416), uCol, smoothstep(8.2, 9.0, uTime)), smoothstep(7.15, 7.9, uTime));
            #else
              col = mix(uFresh, uCol, smoothstep(0.15, 0.9, vAge));
            #endif
          #endif
          #ifdef F_PITCH
            // out of focus while the building is worked on, then in the family of the new paths
            col = mix(col, vec3(0.58, 0.576, 0.596), smoothstep(5.2, 6.0, uTime));
            col = mix(col, vec3(0.765, 0.49, 0.463), smoothstep(6.2, 7.0, uTime));
          #endif
          #ifdef F_GARDEN
            col = mix(col, vec3(0.70, 0.84, 0.74), smoothstep(8.3, 9.0, uTime));
          #endif
          vec2 q = vec2(dot(vRest, uR), dot(vRest, uU));   // the sheet's plane, metres
          #ifdef F_PAPER
            // two turned samples, so no single dent of the stucco repeats visibly
            vec2 q2 = mat2(0.8, 0.6, -0.6, 0.8) * q;
            col *= 1.0 + ((texture2D(tPaper, q / 7.95).r + texture2D(tPaper, q2 / 7.95 + 0.37).r) * 0.996 - 1.0) * 1.3;
          #endif
          #ifdef F_GRAIN
            col *= 0.975 + 0.05 * fract(sin(dot(floor(q * 14.0), vec2(12.9898, 78.233))) * 43758.5453);
          #endif
          float px = length(fwidth(q));
          #ifdef F_DOTS
            float sp = px > 0.17 ? 5.06 : 2.53;   // half as many dots on small screens
            vec2 g = (fract(q / sp) - 0.5) * sp;
            float rad = max(0.075, px * 0.75);
            col = mix(col, vec3(0.17), (1.0 - smoothstep(rad - px * 0.6, rad + px * 0.6, length(g))) * 0.9);
          #endif
          #ifdef F_HATCH
            float s = abs(fract((q.y - q.x) / 0.5) - 0.5) * 2.0;
            float hw = px * 2.6;
            col = mix(col, vec3(0.76, 0.52, 0.77), smoothstep(0.52 - hw, 0.52 + hw, s) * 0.85);
          #endif
          if (vSweep.y != 0.0 && abs(q.x - vSweep.x) < 0.14) { gl_FragColor = vec4(1.0, 0.42, 0.18, 1.0); return; }
          float nl = dot(n, uSun);
          float lit = smoothstep(0.0, 0.12, nl) * getShadowMask();
          vec3 bright = col * mix(0.86, 1.0, clamp(nl * 1.25, 0.0, 1.0));
          // navy shadows; upright walls catch the sky towards their top
          vec3 dark = col * vec3(0.17, 0.245, 0.45);
          float up = (1.0 - abs(n.y)) * uShade * smoothstep(-0.5, 6.5, vPos.y);
          dark = mix(dark, col * vec3(0.80, 0.81, 0.85), up * 0.85);
          #ifdef F_FENCE
            dark = col * vec3(0.78, 0.6, 0.5);
          #endif
          #ifdef F_FLAT
            dark = col * vec3(0.80, 0.42, 0.4);
          #endif
          gl_FragColor = vec4(mix(dark, bright, lit), 1.0);
        }`,
    });
    Object.assign(m.uniforms, shared);
    return m;
  }

  const json = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(`${url} ${r.status}`); return r.json(); });
  const ready = Promise.all([
    json('assets/devcycle-meta.json'),
    bytes('assets/devcycle.bin', () => json('assets/devcycle.json').then((j) => fromBase64(j.data))),
  ]).then(([meta, buf]) => {
    const T = meta.tracks, rand = rng(1984);
    shared.uLo.value.fromArray(meta.lo); shared.uStep.value.fromArray(meta.sc);
    const rows = Math.ceil(T.length / PER_ROW), data = new Float32Array(PER_ROW * TEXELS * rows * 4);
    const moves = T.map((t) => choreograph(meta.classes[t[0]], t, rand));
    if (sound) sounds = score(T, meta.classes, moves);
    T.forEach((t, i) => {
      const [i_, o_] = moves[i];
      const at = ((i % PER_ROW) * TEXELS + Math.floor(i / PER_ROW) * PER_ROW * TEXELS) * 4;
      data.set([t[3], t[4], t[5], t[1], t[6], t[7], t[8], t[2],
        i_[0], o_[0], Math.min(i_[1], 1 - i_[2]), Math.min(o_[1], 1 - o_[2]), i_[2], o_[2], i_[3] || 0, i_[4] || 0], at);
    });
    const tex = new THREE.DataTexture(data, PER_ROW * TEXELS, rows, THREE.RGBAFormat, THREE.FloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    shared.uTracks.value = tex;
    const order = ['ground', 'pitch', 'ground2', 'path', 'green', 'court', 'lines'];
    for (const ch of meta.chunks) {
      const name = meta.classes[ch.c];
      // place and track stay in the 16-bit steps the file holds, half the size of floats; the shader works them out
      const q = new Uint16Array(buf, ch.p, ch.v * 3), track = new Uint16Array(buf, ch.t, ch.v), spot = new Uint16Array(ch.v * 4);
      for (let i = 0; i < ch.v; i++) { spot[i * 4] = q[i * 3]; spot[i * 4 + 1] = q[i * 3 + 1]; spot[i * 4 + 2] = q[i * 3 + 2]; spot[i * 4 + 3] = track[i]; }
      const geo = new THREE.BufferGeometry(), index = new Uint32Array(buf, ch.x, ch.i);
      geo.setAttribute('aSpot', new THREE.BufferAttribute(spot, 4));
      geo.setIndex(new THREE.BufferAttribute(ch.v < 65536 ? new Uint16Array(index) : new Uint32Array(index), 1));
      const mesh = new THREE.Mesh(geo, material(name, Math.max(0, order.indexOf(name))));
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.castShadow = !order.includes(name);
      mesh.customDepthMaterial = depthMat;
      scene.add(mesh);
    }
    scene.add(cuts, vectors);
    state.ready = true;
    resize();
  });

  function resize() {
    if (asleep) return;
    const r = canvas.getBoundingClientRect();
    state.w = Math.max(2, r.width); state.h = Math.max(2, r.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(state.w, state.h, false);
    renderer.getDrawingBufferSize(cuts.material.uniforms.uRes.value);
    cuts.material.uniforms.uPx.value = renderer.getPixelRatio();
    cuts.material.uniforms.uPen.value = state.w < 600 ? 0.9 : 1.8;   // a finer pen on phones
    const a = state.w / state.h, hh = Math.max(FRAME.h * 0.51, (FRAME.w * 0.515) / a);
    Object.assign(camera, { left: -hh * a, right: hh * a, top: hh, bottom: -hh });
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  let lastX = 0;
  canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') { state.drag = true; lastX = e.clientX; } });
  window.addEventListener('pointermove', (e) => { if (state.drag) { state.azT -= (e.clientX - lastX) * 0.005; lastX = e.clientX; } });
  window.addEventListener('pointerup', () => { state.drag = false; });

  const clock = new THREE.Clock();
  function draw(dt) {
    const before = state.u;
    state.u += (state.uT - state.u) * Math.min(1, dt * 7);
    state.az += (state.azT - state.az) * Math.min(1, dt * 4);
    if (Math.abs(state.uT - state.u) < 1e-4) state.u = state.uT;
    if (play) play(sounds, before, state.u, dt, (s) => s.pan);
    if (shared.uTime.value !== state.u || !drawn) renderer.shadowMap.needsUpdate = true;
    drawn = true;
    shared.uTime.value = state.u;
    cuts.visible = state.u > CUTS.leg && state.u < CUTS.leg + 1.4;
    vectors.visible = state.u > VECTORS.grow && state.u < VECTORS.fade[1];
    const v = basis(HOME.az + state.az + Math.sin(clock.elapsedTime * 0.12) * 0.035, HOME.el);
    shared.uEye.value.copy(v.F);
    camera.position.copy(target).addScaledVector(v.F, 160);
    camera.up.copy(v.U);
    camera.lookAt(target);
    view.apply(camera, state.w, state.h, dt, framing(state.u));
    renderer.render(scene, camera);
  }
  (function tick() {
    requestAnimationFrame(tick);
    if (state.active && state.ready) draw(Math.min(clock.getDelta(), 0.05));
  }());

  return {
    ready, view,
    turn: (px) => { state.azT -= px * 0.008; },
    straighten: () => { state.azT = 0; },
    setTime: (u) => { state.uT = u; },
    setActive: (on) => {
      if (on && !state.active) { asleep = false; resize(); clock.getDelta(); }
      if (!on && light && state.ready && !asleep) { asleep = true; drawn = false; release(renderer, scene, [paper, shared.uTracks.value]); }
      if (!on && sound) sound.bed('brush', 0);
      state.active = on;
    },
    snap: (u) => { state.u = state.uT = u; if (state.ready && !asleep) draw(0); },
  };
}
