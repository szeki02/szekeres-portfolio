// TORXA: the live pieces of the section, brought over from the project's own page.
//   lava        the title screen: dithered wax that follows the pointer
//   simulation  movement, trace, form (torxa-sim.js)
//   catalogue   the 31 prototypes as a family tree, with a full-screen inspector
//   freeze      the final sleeve, molten to solid on scroll
//   maker       the Houdini modifier stack on sliders (torxa-maker.js)
//   turntable   the finished object, photographed through one turn (needs no WebGL)
// One WebGL renderer draws everything and copies each picture into the 2D canvas of its view,
// so the section adds a single context to the page. Only the views on screen are drawn.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createSimulation } from './torxa-sim.js';
import { createMaker } from './torxa-maker.js';
import { light } from './device.js';
import { t as tr, translate } from './i18n.js';

const MODELS = 'assets/torxa/';
const FULL_H = 990, MID_Y = 425; // common framing for every sleeve, in mm
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const pad = (n, l = 2) => String(n).padStart(l, '0');

// the names in the lists below, in the language of the page
function named(list) { return list.map((l) => ({ ...l, logic: tr(l.logic), fams: l.fams.map((f) => ({ ...f, name: tr(f.name) })) })); }
// The family tree. `logic` is the kind of change, `old` the first sleeve of a family (its other members come from it;
// without one they come straight from the original), `kids` its variations in the order they stand, `cols` side by side.
const ROOT = 'e1';
const TREE = named([
  { logic: 'Size', fams: [{ id: '0', name: 'Original + size', cols: 1, kids: ['0a', '0b'] }] },
  { logic: 'Skeletal', fams: [
    { id: '5', name: 'Lattice cage', cols: 1, kids: ['5a', '5b'] },
    { id: '4', name: 'Contour louvres', cols: 2, kids: ['4a', '4b', '4c'] },
  ] },
  { logic: 'Melt', fams: [{ id: '2', name: 'Molten drip', cols: 2, old: 'e3', kids: ['2a', '2b', '2c', '2d'] }] },
  { logic: 'Deconstructive', fams: [
    { id: '3', name: 'Voronoi perforation', cols: 2, kids: ['3a', '3c', '3d', '3b'] },
    { id: '6', name: 'Swirls + gaps', cols: 3, old: 'e4', twin: '6a', kids: ['6g', '6b', '6d', '6f', '6e', '6c', '6h', '6i'] },
  ] },
  { logic: 'Torsion', fams: [{ id: '1', name: 'Helix twist', cols: 2, old: 'e2', kids: ['1a', '1b', '1c'] }] },
]);
const FAMS = TREE.flatMap((l) => l.fams);
// sleeves that also take a move from another family: [sleeve, taken from, what]
const CROSS = [['6d', '1a', 'helix twist'], ['6g', '3b', 'perforation'], ['final', 'e2', 'helix twist']].map(([to, from, what]) => [to, from, tr(what)]);
const familyOf = (code) => FAMS.find((f) => f.old === code || f.twin === code || f.kids.includes(code));
const parentOf = (code) => {
  if (code === ROOT) return null;
  if (code === 'final') return '6i';
  const f = familyOf(code);
  return code === f.old || code === f.twin || !f.old ? ROOT : f.old;
};
const childrenOf = (code) => SLEEVES.map((s) => s[0]).filter((c) => parentOf(c) === code);
// [code, name, width, depth, height in mm]; in the order the inspector steps through them
const SLEEVES = [
  ['0a', 'Wider + shorter', 211, 202, 663], ['0b', 'Slimmer + taller', 154, 147, 844],
  ['1a', 'Gentle twist', 179, 174, 753], ['1b', 'Corkscrew crown', 203, 211, 754], ['1c', 'Pinched, reverse twist', 179, 170, 753],
  ['2a', 'Soft melt', 169, 163, 752], ['2b', 'Heavy drips', 176, 167, 753], ['2c', 'Fine dribbles', 176, 168, 754], ['2d', 'Coarse volume', 169, 160, 751],
  ['3a', 'Large cells', 176, 169, 753], ['3b', 'Fine lace', 178, 169, 753], ['3c', 'Tall cells', 177, 168, 753], ['3d', 'Band only', 178, 169, 753],
  ['4a', 'Stacked fins', 177, 169, 753], ['4b', 'Spiral fins', 178, 168, 753], ['4c', 'Coarse slats', 178, 169, 753],
  ['5a', 'Fine cage', 179, 170, 751], ['5b', 'Bold cage', 179, 172, 750],
  ['6a', 'Current settings', 177, 170, 756], ['6b', 'Calm surface', 177, 169, 753], ['6c', 'Deep swirls', 188, 187, 765], ['6d', 'Twisted swirls', 180, 173, 756],
  ['6e', 'Turbulent flow', 177, 173, 756], ['6f', 'Slotted', 178, 173, 757], ['6g', 'Perforated', 178, 173, 758], ['6h', 'Thin wall', 177, 166, 751], ['6i', 'Combined', 185, 179, 757],
  ['e1', 'Original', 182, 175, 754], ['e2', 'Helix twist', 198, 185, 754], ['e3', 'Molten drip', 180, 173, 757], ['e4', 'Edited original', 177, 170, 756],
  ['final', 'The final sleeve', 185, 171, 649],
].map(([code, name, ...size]) => [code, tr(name), ...size]);
const sleeveAt = (code) => SLEEVES.findIndex((s) => s[0] === code);
const label = (code) => (code === 'final' ? tr('Final') : code.toUpperCase());
// the final sleeve exists in one detail only, and the sections below use the same model
const modelName = (code, detail) => (code === 'final' ? 'hi/final' : `${detail}/${code}`);

/* ---------- shaders ---------- */
const SLEEVE_VS = `uniform float amp; uniform float time; varying vec3 vN; varying vec3 vV;
void main() {
  vec3 p = position;
  float w = sin(p.y * .024 + time * 1.6 + p.x * .03) * cos(p.z * .028 + time * 1.2 + p.y * .011);
  p += normal * w * amp;
  p.x += sin(p.y * .009 + time * .9) * amp * .9;
  p.z += cos(p.y * .008 + time * .7) * amp * .6;
  p.y -= amp * 1.2 * (1. - smoothstep(0., 650., position.y));
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vN = normalize(normalMatrix * normal); vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const RAMP = `vec3 ramp(float t) {
  vec3 c = mix(vec3(.08, .04, .29), vec3(.23, .13, .77), smoothstep(0., .3, t));
  c = mix(c, vec3(.18, .50, .82), smoothstep(.3, .5, t));
  c = mix(c, vec3(.25, .75, .48), smoothstep(.5, .68, t));
  c = mix(c, vec3(.66, .94, .10), smoothstep(.68, .85, t));
  return mix(c, vec3(.86, 1., 0.), smoothstep(.85, 1., t));
}`;
const SLEEVE_FS = `uniform float mode; uniform float heat; varying vec3 vN; varying vec3 vV;
${RAMP}
void main() {
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(vV);
  float d = dot(n, normalize(vec3(-.45, .65, .6))) * .5 + .5, f = pow(max(dot(n, v), 0.), .7);
  float t = clamp(d * .85 + f * .3 - .2 + heat * .25, 0., 1.);
  vec3 c = mode < .5 ? ramp(t) : vec3(.84, .82, .80) * (.22 + .78 * d) * (.55 + .45 * f);
  gl_FragColor = vec4(c, 1.);
}`;
const LAVA_FS = `uniform vec2 R; uniform float t; uniform vec3 M;
float b2(vec2 a) { a = floor(a); return fract(dot(a, vec2(.5, a.y * .75))); }
float b4(vec2 a) { return b2(.5 * a) * .25 + b2(a); }
vec3 ramp(float v) {
  vec3 c = mix(vec3(.106, .059, .333), vec3(.20, .11, .62), smoothstep(0., .28, v));
  c = mix(c, vec3(.18, .42, .85), smoothstep(.28, .48, v));
  c = mix(c, vec3(.22, .72, .55), smoothstep(.48, .64, v));
  c = mix(c, vec3(.62, .93, .12), smoothstep(.64, .8, v));
  return mix(c, vec3(.81, .99, 0.), smoothstep(.8, .95, v));
}
void main() {
  vec2 uv = gl_FragCoord.xy / R; float a = R.x / R.y; vec2 p = vec2(uv.x * a, uv.y);
  p += .035 * vec2(sin(p.y * 6. + t * .6), cos(p.x * 5. - t * .5)) + .015 * vec2(sin(p.y * 17. - t), cos(p.x * 15. + t * 1.3));
  float f = 0.;
  for (int i = 0; i < 11; i++) {
    float fi = float(i);
    float sp = .035 + .03 * fract(fi * .731);
    float y = mod(fi * .297 + t * sp, 1.9) - .45;
    float x = (.08 + .84 * fract(fi * .618 + .11)) * a + .07 * sin(t * .35 + fi * 1.7) + .03 * sin(y * 6. + fi);
    float r = .075 + .085 * fract(fi * .913) + .02 * sin(t * .8 + fi * 2.3);
    r *= clamp(a * 1.15, .5, 1.);
    vec2 d = p - vec2(x, y); d.y *= .85 + .25 * sin(fi + t * .3);
    f += r * r / dot(d, d);
  }
  f += .38 * exp(-uv.y * 8.) + .25 * exp(-(1. - uv.y) * 9.);
  vec2 md = p - vec2(M.x * a, M.y); f += M.z * .016 / dot(md, md);
  float v = smoothstep(.25, 2., f);
  v += (b4(gl_FragCoord.xy) - .5) * .16;
  v = floor(clamp(v, 0., 1.) * 7. + .5) / 7.;
  gl_FragColor = vec4(ramp(v), 1.);
}`;

const sleeveMaterial = (mode) => new THREE.ShaderMaterial({
  vertexShader: SLEEVE_VS, fragmentShader: SLEEVE_FS, side: THREE.DoubleSide,
  uniforms: { mode: { value: mode }, amp: { value: 0 }, time: { value: 0 }, heat: { value: 0 } },
});
const floorRing = (inner, outer) => {
  const ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 128), new THREE.MeshBasicMaterial({ color: 0x3d89c7, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  return ring;
};
// camera distance at which every sleeve fits the frame
const fitDistance = (cam, aspect, k = 1, half = 170) => {
  const v = THREE.MathUtils.degToRad(cam.fov) / 2, h = Math.atan(Math.tan(v) * aspect);
  return Math.max(FULL_H / 2 / Math.tan(v), half / Math.tan(h)) * k;
};

/* ---------- models: u32 [vertices, triangles], f32 [min xyz, size xyz], u16 xyz, u16 triangles ---------- */
const models = new Map();
function decode(buf) {
  const [nv, nf] = new Uint32Array(buf, 0, 2), box = new Float32Array(buf, 8, 6), q = new Uint16Array(buf, 32, nv * 3);
  const pos = new Float32Array(nv * 3);
  for (let i = 0; i < pos.length; i++) pos[i] = box[i % 3] + (q[i] / 65535) * box[3 + (i % 3)];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf.slice(32 + nv * 6, 32 + nv * 6 + nf * 6)), 1));
  g.computeVertexNormals();
  return g;
}
function loadModel(name) {
  if (!models.has(name)) {
    const job = fetch(`${MODELS}${name}.bin`)
      .then((r) => { if (!r.ok) throw new Error(`model ${name}: ${r.status}`); return r.arrayBuffer(); })
      .then(decode);
    job.catch(() => models.delete(name)); // a later view may try again
    models.set(name, job);
  }
  return models.get(name);
}

/* ---------- the shared renderer ---------- */
function createStage(ticker) {
  const views = [];
  let renderer = null, bw = 0, bh = 0, solo = null, prev = performance.now();
  const dpr = () => Math.min(window.devicePixelRatio || 1, light ? 1.5 : 2);

  const paint = (view, now, dt) => {
    const c = view.canvas, w = Math.round(c.clientWidth * (view.scale || dpr())), h = Math.round(c.clientHeight * (view.scale || dpr()));
    if (!w || !h) return;
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
      renderer.setClearColor(0, 0);
      renderer.autoClear = false;
    }
    if (w > bw || h > bh) { bw = Math.max(bw, w); bh = Math.max(bh, h); renderer.setSize(bw, bh, false); }
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    renderer.setScissorTest(true);
    renderer.setScissor(0, 0, w, h);
    renderer.setViewport(0, 0, w, h);
    renderer.clear();
    if (view.draw(renderer, w, h, now, dt) === false) return;
    const g = view.ctx || (view.ctx = c.getContext('2d'));
    g.clearRect(0, 0, w, h);
    g.drawImage(renderer.domElement, 0, bh - h, w, h, 0, 0, w, h);
  };

  // Every picture is copied from the shared canvas to the page, and Safari copies that canvas whole. On a phone it is
  // therefore only as large as what is on screen needs, and next to nothing while none of it is
  const fit = () => {
    const seen = solo ? [solo] : views.filter((v) => v.seen && (!v.ready || v.ready()));
    const w = Math.max(1, ...seen.map((v) => Math.round(v.canvas.clientWidth * (v.scale || dpr()))));
    const h = Math.max(1, ...seen.map((v) => Math.round(v.canvas.clientHeight * (v.scale || dpr()))));
    if (w !== bw || h !== bh) { bw = w; bh = h; renderer.setSize(w, h, false); }
  };

  let failed = false;
  ticker.add(() => {
    const now = performance.now(), dt = Math.min(64, now - prev);
    prev = now;
    if (failed || document.hidden) return;
    try {
      if (light && renderer) fit();
      if (solo) { paint(solo, now, dt); return; }
      for (const v of views) {
        if (!v.seen || (v.ready && !v.ready())) continue;
        v.wait = (v.wait || 0) + dt;
        const every = v.every || (light ? 30 : 0);   // thirty pictures a second are enough for a phone
        if (every && v.wait < every && !v.eager) continue;
        paint(v, now, v.wait);
        v.wait = 0;
      }
    } catch (err) {
      failed = true;
      console.error('TORXA 3D stopped', err);
    }
  });

  return {
    // view: { canvas, draw(renderer, w, h, now, dt), near(), ready(), every, scale }
    add(view) {
      view.seen = false;
      views.push(view);
      new IntersectionObserver(([e]) => { view.seen = e.isIntersecting; }).observe(view.canvas);
      if (view.near) {
        const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); view.near(); } }, { rootMargin: '80% 0px' });
        io.observe(view.canvas);
      }
      return view;
    },
    // while the inspector is open only its own view is drawn
    solo(view) { solo = view; },
  };
}

// drag to turn; touch keeps vertical scrolling (touch-action: pan-y in the stylesheet)
function dragToTurn(el, turn, { min = -0.4, max = 0.8, touch = true } = {}) {
  let d = null;
  el.addEventListener('pointerdown', (e) => {
    if (e.button || (!touch && e.pointerType === 'touch')) return;
    d = { x: e.clientX, y: e.clientY, yaw: turn.yaw, pitch: turn.pitch, id: e.pointerId };
    el.setPointerCapture(e.pointerId);
    turn.held = true;
  });
  el.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    turn.yaw = d.yaw + (e.clientX - d.x) * 0.01;
    turn.pitch = clamp(d.pitch + (e.clientY - d.y) * 0.006, min, max);
    turn.last = performance.now();
  });
  const end = () => { d = null; turn.held = false; };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    turn.yaw += e.key === 'ArrowLeft' ? -0.3 : 0.3;
    turn.last = performance.now();
    e.preventDefault();
  });
}
const newTurn = (yaw, pitch) => ({ yaw, pitch, held: false, last: -1e9 });
const resting = (turn, now) => !turn.held && now - turn.last > 2500;

/* ---------- lava ---------- */
function initLava(box, stage, reduced) {
  const canvas = box.querySelector('canvas');
  const uniforms = { R: { value: new THREE.Vector2() }, t: { value: 0 }, M: { value: new THREE.Vector3(0.5, 0.3, 0) } };
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const quad = new THREE.Mesh(tri, new THREE.ShaderMaterial({ uniforms, vertexShader: 'void main() { gl_Position = vec4(position, 1.); }', fragmentShader: LAVA_FS, depthTest: false }));
  quad.frustumCulled = false;
  scene.add(quad);
  let tx = 0.5, ty = 0.3, moved = 0, swell = 0;
  const aim = (e) => {
    const r = canvas.getBoundingClientRect();
    tx = (e.clientX - r.left) / r.width;
    ty = 1 - (e.clientY - r.top) / r.height;
    moved = performance.now();
  };
  box.addEventListener('pointermove', aim);
  box.addEventListener('pointerdown', (e) => { aim(e); swell = Math.min(1.6, swell + 1); });
  box.addEventListener('pointerleave', () => { moved = 0; });
  let drawn = false;
  stage.add({
    canvas, scale: 1 / 6, every: 30,
    ready: () => !reduced || !drawn,
    draw(renderer, w, h, now) {
      const m = uniforms.M.value;
      m.x += (tx - m.x) * 0.08;
      m.y += (ty - m.y) * 0.08;
      swell *= 0.94;
      m.z += ((moved && now - moved < 2500 ? 1 : 0) + swell - m.z) * 0.06;
      uniforms.R.value.set(w, h);
      uniforms.t.value = reduced ? 12 : now / 1000 + 7;
      renderer.render(scene, cam);
      drawn = true;
    },
  });
}

/* ---------- the final sleeve: molten to solid with the scroll ---------- */
function initFreeze(sec, stage, reduced) {
  const canvas = sec.querySelector('canvas'), value = sec.querySelector('.tx-freeze__value'), bar = sec.querySelector('.tx-freeze__bar');
  const states = [...sec.querySelectorAll('.tx-freeze__states li')];
  bar.innerHTML = '<i></i>'.repeat(24);
  const cells = [...bar.children];
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 10, 20000), mat = sleeveMaterial(0), ring = floorRing(140, 142);
  scene.add(ring);
  const turn = newTurn(0.4, 0.1);
  dragToTurn(canvas, turn);
  let mesh = null;
  stage.add({
    canvas,
    near: () => loadModel('hi/final')
      .then((g) => { mesh = new THREE.Mesh(g, mat); scene.add(mesh); sec.classList.add('is-ready'); })
      .catch((err) => { console.warn(err); sec.querySelector('.tx-load').textContent = tr('The model could not be loaded'); }),
    ready: () => !!mesh,
    draw(renderer, w, h, now, dt) {
      const r = sec.getBoundingClientRect(), run = r.height - window.innerHeight;
      const p = reduced || run < 10 ? 1 : clamp(-r.top / run), melt = 1 - smooth(0.08, 0.72, p);
      mat.uniforms.amp.value = melt * 34;
      mat.uniforms.heat.value = melt;
      mat.uniforms.time.value = now / 1000;
      if (!reduced && resting(turn, now)) turn.yaw += dt * 0.00025;
      const wide = canvas.clientWidth > 820;
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      const d = fitDistance(cam, wide ? cam.aspect * 0.5 : cam.aspect, wide ? 1 : 1.75), lookY = MID_Y - 40 - (wide ? 0 : 340);
      cam.position.set(0, lookY + Math.sin(turn.pitch) * d, Math.cos(turn.pitch) * d);
      cam.lookAt(0, lookY, 0);
      mesh.rotation.y = ring.rotation.z = turn.yaw + p * Math.PI * 1.6;
      mesh.position.set(wide ? -210 : 0, (1 - smooth(0, 0.25, p)) * -160, 0);
      ring.position.x = mesh.position.x;
      renderer.render(scene, cam);
      const fluid = Math.round(melt * 100), state = p < 0.34 ? 0 : p < 0.68 ? 1 : 2;
      value.textContent = pad(fluid, 3);
      cells.forEach((c, i) => c.classList.toggle('is-on', i < (fluid / 100) * 24));
      states.forEach((s, i) => s.classList.toggle('is-on', i === state));
    },
  });
}

/* ---------- inspector ---------- */
// the relatives of a sleeve, as [relation, codes]
function kin(code) {
  const fam = familyOf(code), parent = parentOf(code), rows = [];
  if (parent) rows.push([tr('comes from'), [parent]]);
  const taken = CROSS.filter((c) => c[0] === code).map((c) => c[1]);
  if (taken.length) rows.push([tr('also takes from'), taken]);
  if (fam && fam.twin && (code === fam.old || code === fam.twin)) rows.push([tr('same form as'), [code === fam.old ? fam.twin : fam.old]]);
  if (fam && fam.kids.includes(code)) rows.push([tr('siblings'), fam.kids.filter((c) => c !== code)]);
  const led = code === ROOT ? FAMS.map((f) => f.old || f.kids[0]) : [...childrenOf(code), ...CROSS.filter((c) => c[1] === code).map((c) => c[0])];
  if (led.length) rows.push([tr(code === ROOT ? 'first of each family' : 'leads to'), led]);
  return rows;
}

function createInspector(stage, { reduced, lenis }) {
  const root = document.createElement('div');
  root.className = 'tx-view';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'tx-view-name');
  root.setAttribute('data-lenis-prevent', '');
  root.innerHTML = `
    <div class="tx-view__stage"><canvas></canvas><span class="tx-load"></span></div>
    <aside class="tx-view__side">
      <div class="tx-view__row"><button type="button" class="tx-btn" data-act="prev" aria-label="Previous sleeve">←</button><button type="button" class="tx-btn" data-act="next" aria-label="Next sleeve">→</button><button type="button" class="tx-btn tx-view__close" data-act="close" aria-label="Close the inspector">✕</button></div>
      <p class="tx-view__code px"></p>
      <h3 id="tx-view-name"></h3>
      <p class="tx-view__family"></p>
      <dl></dl>
      <div class="tx-view__kin"></div>
      <div class="tx-view__row" role="group" aria-label="Shading"><button type="button" class="tx-btn" data-mode="0" aria-pressed="true">colour</button><button type="button" class="tx-btn" data-mode="1" aria-pressed="false">clay</button><button type="button" class="tx-btn" data-mode="2" aria-pressed="false">wire</button></div>
      <div class="tx-view__row"><button type="button" class="tx-btn" data-act="spin">auto-rotate</button><button type="button" class="tx-btn" data-act="reset">reset view</button></div>
      <p class="tx-view__hint">Drag to orbit, scroll or pinch to zoom, right-drag to pan. Arrow keys step through the sleeves, Esc closes.</p>
    </aside>`;
  translate(root);
  document.body.append(root);
  const $ = (s) => root.querySelector(s);
  const canvas = $('canvas'), note = $('.tx-load'), closeBtn = $('[data-act="close"]'), spinBtn = $('[data-act="spin"]');
  const modes = [...root.querySelectorAll('[data-mode]')];
  const mats = [sleeveMaterial(0), sleeveMaterial(1), new THREE.MeshBasicMaterial({ color: 0xcefc00, wireframe: true, transparent: true, opacity: 0.45, depthWrite: false })];
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 5, 20000);
  scene.add(floorRing(150, 153));
  const ctl = new OrbitControls(cam, canvas);
  Object.assign(ctl, { enableDamping: true, autoRotate: !reduced, autoRotateSpeed: 1.4, minDistance: 250, maxDistance: 5000 });
  spinBtn.setAttribute('aria-pressed', ctl.autoRotate);
  let index = -1, mode = 0, mesh = null, lastFocus = null;

  const reset = () => {
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight), d = fitDistance(cam, aspect) * 1.05;
    cam.position.set(d * 0.35, MID_Y + d * 0.18, d * 0.93);
    ctl.target.set(0, MID_Y, 0);
    ctl.update();
  };
  const setMesh = (g) => {
    if (mesh) scene.remove(mesh);
    mesh = g ? new THREE.Mesh(g, mats[mode]) : null;
    if (mesh) scene.add(mesh);
  };
  const view = {
    canvas,
    draw(renderer, w, h) {
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      ctl.update();
      renderer.render(scene, cam);
    },
  };
  const show = (i) => {
    index = i;
    const [code, name, width, depth, height] = SLEEVES[i];
    $('.tx-view__code').textContent = label(code);
    $('h3').textContent = name;
    const fam = familyOf(code);
    $('.tx-view__family').textContent = fam ? fam.name : tr(code === ROOT ? 'Where every branch starts' : 'Where two branches meet');
    $('.tx-view__kin').innerHTML = kin(code).map(([what, codes]) => `<p><span>${what}</span>${codes.map((c) => `<button type="button" class="tx-btn" data-go="${c}" aria-label="${label(c)}, ${SLEEVES[sleeveAt(c)][1]}">${label(c)}</button>`).join('')}</p>`).join('');
    $('dl').innerHTML = `<dt>${tr('Width')}</dt><dd>${width} mm</dd><dt>${tr('Depth')}</dt><dd>${depth} mm</dd><dt>${tr('Height')}</dt><dd>${height} mm</dd>`;
    setMesh(null);
    note.textContent = tr('Loading the model…');
    const current = (g) => { if (index !== i) return false; setMesh(g); return true; };
    loadModel(modelName(code, 'lo'))
      .then((g) => { if (current(g)) note.textContent = tr('Loading full detail…'); return loadModel(modelName(code, 'hi')); })
      .then((g) => { if (current(g)) note.textContent = ''; })
      .catch(() => { if (index === i) note.textContent = mesh ? tr('Showing the preview model') : tr('The model could not be loaded'); });
  };
  const open = (i) => {
    lastFocus = document.activeElement;
    root.classList.add('is-open');
    document.body.classList.add('lb-open');
    lenis.stop();
    show(i);
    reset();
    stage.solo(view);
    closeBtn.focus({ preventScroll: true });
  };
  const close = () => {
    root.classList.remove('is-open');
    document.body.classList.remove('lb-open');
    lenis.start();
    stage.solo(null);
    setMesh(null);
    index = -1;
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  };
  const step = (dir) => show((index + dir + SLEEVES.length) % SLEEVES.length);
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.go) {
      show(sleeveAt(b.dataset.go));
      closeBtn.focus({ preventScroll: true }); // the pressed button has gone with the old list
    } else if (b.dataset.mode) {
      mode = +b.dataset.mode;
      modes.forEach((m) => m.setAttribute('aria-pressed', m === b));
      if (mesh) mesh.material = mats[mode];
    } else if (b.dataset.act === 'spin') {
      ctl.autoRotate = !ctl.autoRotate;
      b.setAttribute('aria-pressed', ctl.autoRotate);
    } else ({ prev: () => step(-1), next: () => step(1), close, reset })[b.dataset.act]();
  });
  window.addEventListener('keydown', (e) => {
    if (index < 0) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'Tab') {
      // keep the focus inside the dialog
      const all = [...root.querySelectorAll('button')], at = all.indexOf(document.activeElement);
      e.preventDefault();
      all[(at + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
    }
  });
  return { open };
}

/* ---------- catalogue: the family tree ---------- */
function initCatalogue(box, stage, { reduced, lenis }) {
  const tree = box.querySelector('.tx-tree');
  const card = (code) => {
    const [, name] = SLEEVES[sleeveAt(code)], taken = CROSS.find((c) => c[0] === code), from = parentOf(code);
    return `<article class="tx-card" data-code="${code}">
      <div class="tx-card__stage"><canvas data-cursor="drag"></canvas></div>
      <button type="button" aria-label="${tr('Inspect in 3D:')} ${label(code)}, ${name}${from ? ` (${tr('comes from')} ${label(from)})` : ''}${taken ? ` + ${taken[2]}, ${label(taken[1])}` : ''}"><span class="px">${label(code)}</span><b>${name}</b>${taken ? `<small>+ ${taken[2]}</small>` : ''}</button>
    </article>`;
  };
  const family = (f) => `<section class="tx-fam" data-fam="${f.id}" style="--cols: ${f.cols}">
      <h4>${f.name}</h4>
      ${f.old ? `<div class="tx-fam__old">${card(f.old)}${f.twin ? card(f.twin) : ''}</div>` : ''}
      <div class="tx-fam__kids">${f.kids.map(card).join('')}</div>
    </section>`;
  tree.innerHTML = `<svg aria-hidden="true"></svg>
    <div class="tx-tree__root">${card(ROOT)}</div>
    <div class="tx-tree__rows">${TREE.map((l, i) => `<div class="tx-logic"><p class="tx-logic__name px">${l.logic}</p><div class="tx-logic__fams">${l.fams.map(family).join('')}</div>${i === TREE.length - 1 ? `<div class="tx-tree__final">${card('final')}</div>` : ''}</div>`).join('')}</div>`;
  const cards = new Map([...tree.querySelectorAll('.tx-card')].map((c) => [c.dataset.code, c]));
  const inspector = createInspector(stage, { reduced, lenis });
  drawBranches(tree, cards);

  // all of them turn together and show the same side, so that relatives can be compared; four models and the final one
  // were saved a tenth of a turn away from the rest
  const facing = (code) => (['e1', 'e2', 'e3', '6i', 'final'].includes(code) ? 0 : -0.58);
  const cam = new THREE.PerspectiveCamera(26, 1, 10, 10000), scene = new THREE.Scene(), mat = sleeveMaterial(0), LOOK_Y = 415;
  [...cards].forEach(([code, el], i) => {
    const canvas = el.querySelector('canvas'), turn = newTurn(0, 0.12), name = modelName(code, 'lo');
    let mesh = null, hover = false, boost = 0, down = null, close = false;
    const open = () => inspector.open(sleeveAt(code));
    dragToTurn(canvas, turn, { min: -0.5, max: 0.9, touch: false });
    el.addEventListener('pointerenter', (e) => { hover = e.pointerType === 'mouse'; });
    el.addEventListener('pointerleave', () => { hover = false; });
    // a click opens the inspector, a drag turns the model
    canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
    canvas.addEventListener('click', (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) open(); });
    el.querySelector('button').addEventListener('click', open);
    const load = () => loadModel(name)
      .then((g) => { if (close && !mesh) { mesh = new THREE.Mesh(g, mat); el.classList.add('is-ready'); } })
      .catch((err) => console.warn(err));
    // models load as they come near; a phone also lets go of them again (the final one is shared with the sections below)
    new IntersectionObserver(([e]) => {
      close = e.isIntersecting;
      if (close) load();
      else if (light && mesh && code !== 'final') {
        mesh.geometry.dispose();
        mesh = null;
        models.delete(name);
        el.classList.remove('is-ready');
      }
    }, { rootMargin: light ? '50% 0px' : '80% 0px' }).observe(canvas);
    stage.add({
      canvas, every: light ? 66 : 45, wait: i * 4, // many small ones at once: fewer pictures each, and not all together
      get eager() { return turn.held || hover; },
      ready: () => !!mesh,
      draw(renderer, w, h, now, dt) {
        boost += ((hover ? 1 : 0) - boost) * 0.08;
        if (resting(turn, now)) turn.yaw = Math.atan2(Math.sin(turn.yaw), Math.cos(turn.yaw)) * Math.exp(-dt / 600); // back in step after a drag
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
        const d = fitDistance(cam, cam.aspect, 0.935 - boost * 0.03, 140);
        cam.position.set(0, LOOK_Y + Math.sin(turn.pitch) * d, Math.cos(turn.pitch) * d);
        cam.lookAt(0, LOOK_Y, 0);
        mesh.rotation.y = facing(code) + turn.yaw + (reduced ? 0 : now * 0.00035);
        scene.add(mesh);
        renderer.render(scene, cam);
        scene.remove(mesh);
      },
    });
  });
}

// The branches are drawn over the measured places of the sleeves, in two arrangements: growing down on a wide
// screen, and along a trunk at the left edge on a narrow one.
function drawBranches(tree, cards) {
  const svg = tree.querySelector('svg'), wide = window.matchMedia('(min-width: 1101px)');
  let edges = [];
  const draw = () => {
    const o = tree.getBoundingClientRect();
    if (!o.width) return;
    const at = (el) => {
      const r = el.getBoundingClientRect(), x = r.left - o.left, y = r.top - o.top;
      return { l: x, r: x + r.width, t: y, b: y + r.height, x: x + r.width / 2, y: y + r.height / 2 };
    };
    const place = (code) => { const a = at(cards.get(code)), s = at(cards.get(code).firstElementChild); return { ...a, y: s.y }; };
    const LIFT = 11; // how far above a row its bar runs
    edges = [];
    const add = (to, d, kind = '') => edges.push({ to, d, kind });
    const root = place(ROOT);
    let final = '';

    tree.querySelectorAll('.tx-logic').forEach((node, i) => {
      const name = at(node.querySelector('.tx-logic__name'));
      TREE[i].fams.forEach((f) => {
        const sec = tree.querySelector(`[data-fam="${f.id}"]`), s = at(sec), head = at(sec.querySelector('h4'));
        const kids = f.kids.map((code) => [code, place(code)]);
        const first = f.old ? place(f.old) : kids[0][1];
        if (wide.matches) {
          const bus = name.t - 22, side = s.l - 9;
          const down = `M${root.x} ${root.b + 6}V${bus}H${name.x}V${name.t - 6}M${name.x} ${name.b + 6}V${head.t - 16}H${head.x}V${head.t - 6}M${head.x} ${head.b + 6}`;
          // from a point above the rows to a sleeve: straight to the first row, by the side of the family to the later ones
          const reach = (k, x, row) => (k.t < row + 4 ? `V${k.t - LIFT}H${k.x}V${k.t - 3}` : `V${row - LIFT}H${side}V${k.t - LIFT}H${k.x}V${k.t - 3}`);
          if (f.old) add(f.old, `${down}V${first.t - LIFT}H${first.x}V${first.t - 3}`);
          const start = f.old ? `M${first.x} ${first.b + 6}` : down;
          kids.forEach(([code, k]) => add(code, start + reach(k, first.x, kids[0][1].t)));
          if (f.twin) { const t = place(f.twin); add(f.twin, `M${first.r - 6} ${first.y - 2.5}H${t.l + 6}M${first.r - 6} ${first.y + 2.5}H${t.l + 6}`, 'twin'); }
          if (f.id === '1') { const e = place('final'); final = `${start}V${kids[0][1].t - LIFT}H${side}V${e.t - LIFT}H${e.x}V${e.t - 3}`; }
        } else {
          const trunk = 4, down = `M${root.l} ${root.y}H${trunk}V${first.t - LIFT}`;
          if (f.old) {
            const side = first.r + (kids[0][1].l - first.r) / 2;
            add(f.old, `${down}H${first.x}V${first.t - 3}`);
            kids.forEach(([code, k]) => add(code, `M${first.r - 4} ${first.y}H${side}V${k.t - LIFT}H${k.x}V${k.t - 3}`));
            if (f.twin) { const t = place(f.twin); add(f.twin, `M${t.x - 2.5} ${first.b + 5}V${t.t - 3}M${t.x + 2.5} ${first.b + 5}V${t.t - 3}`, 'twin'); }
            if (f.id === '1') { const e = place('final'); final = `M${first.x} ${first.b + 6}V${e.t - LIFT}H${e.x}V${e.t - 3}`; }
          } else kids.forEach(([code, k]) => add(code, `${down}H${k.x}V${k.t - 3}`));
        }
      });
    });

    // the final sleeve, and the moves taken from another family
    const last = place('6i'), end = place('final'), lane = wide.matches ? last.r + (end.l - last.r) / 2 : Math.min(o.width + 7, last.r + 30);
    add('final', `M${last.r - 4} ${last.y}H${lane}V${end.y}H${wide.matches ? end.l + 8 : end.r - 8}`);
    add('final', final, 'cross');
    if (wide.matches) CROSS.filter(([to]) => to !== 'final').forEach(([to, from]) => {
      const a = place(from), b = place(to), right = b.l > a.l;
      add(to, `M${right ? a.r - 6 : a.l + 6} ${a.y}H${right ? (a.r + b.l) / 2 : (a.l + b.r) / 2}V${b.y}H${right ? b.l + 6 : b.r - 6}`, 'cross');
    });
    svg.setAttribute('viewBox', `0 0 ${o.width} ${o.height}`);
    svg.innerHTML = edges.map((e) => `<path data-to="${e.to}" class="${e.kind}" d="${e.d.replace(/\d+\.\d+/g, (n) => (+n).toFixed(1))}"/>`).join('');
  };

  // pointing at a sleeve lights its line of descent and steps the other families back
  const light = (code) => {
    const line = new Set(), shown = new Set();
    for (const todo = code ? [code] : []; todo.length;) {
      const c = todo.pop();
      if (line.has(c)) continue;
      line.add(c);
      const p = parentOf(c);
      if (p) todo.push(p);
      CROSS.filter((x) => x[0] === c).forEach((x) => todo.push(x[1]));
    }
    line.forEach((c) => shown.add(c));
    const fam = code && familyOf(code);
    if (fam) [fam.old, fam.twin, ...fam.kids].forEach((c) => shown.add(c));
    if (code) { childrenOf(code).forEach((c) => shown.add(c)); CROSS.filter((x) => x[1] === code).forEach((x) => shown.add(x[0])); }
    tree.classList.toggle('is-tracing', !!code && code !== ROOT);
    cards.forEach((el, c) => el.classList.toggle('is-kin', shown.has(c)));
    const paths = [...svg.children];
    paths.forEach((p) => p.classList.toggle('is-on', line.has(p.dataset.to)));
    svg.append(...paths.filter((p) => p.classList.contains('is-on'))); // on top of the others
  };
  cards.forEach((el, code) => {
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') light(code); });
    el.addEventListener('pointerleave', () => light(null));
    el.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) light(code); });
    el.addEventListener('focusout', () => light(null));
  });
  new ResizeObserver(draw).observe(tree);
}

/* ---------- turntable ---------- */
// The photographs of one full turn, steadied, evened out in colour and filled in to 116 frames.
// spin.bin: u32 frame count, u32 size of each frame, then the frames (WebP).
function initTurntable(box, ticker, reduced) {
  const RATE = 6; // photographs a second: slow enough to read as stop-motion
  const stage = box.querySelector('.tx-spin__stage'), canvas = stage.querySelector('canvas'), play = box.querySelector('button'), count = box.querySelector('.tx-spin__count');
  const g = canvas.getContext('2d'), decoded = new Map();
  let frames = null, pos = 0, playing = !reduced, seen = false, d = null, drawn = -1, prev = 0;
  const wrap = (k) => ((k % frames.length) + frames.length) % frames.length;
  const setPlaying = (on) => { playing = on; play.textContent = tr(on ? 'pause' : 'play'); };
  setPlaying(playing);

  // only the frames around the current one are kept decoded
  const prepare = (at) => {
    const near = new Set();
    for (let i = -3; i <= 8; i++) near.add(wrap(at + i));
    decoded.forEach((bmp, k) => { if (!near.has(k) && bmp) { bmp.close(); decoded.delete(k); } });
    near.forEach((k) => {
      if (decoded.has(k)) return;
      decoded.set(k, null);
      createImageBitmap(frames[k]).then((bmp) => decoded.set(k, bmp)).catch(() => {});
    });
  };
  // each photograph is held, then cut to the next; the last one stays until the next is decoded
  const draw = () => {
    const at = Math.floor(pos), photo = decoded.get(wrap(at));
    if (at === drawn || !photo) return;
    g.drawImage(photo, 0, 0);
    drawn = at;
    count.textContent = `${pad(Math.floor((wrap(at) / frames.length) * 360), 3)}°`;
  };
  ticker.add((time) => {
    const dt = Math.min(0.1, time - prev);
    prev = time;
    if (!frames || !seen) return;
    if (playing && !d) pos = (pos + dt * RATE) % frames.length;
    prepare(Math.floor(pos));
    draw();
  });

  const near = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    fetch(`${MODELS}spin.bin`)
      .then((r) => { if (!r.ok) throw new Error(`turntable: ${r.status}`); return r.arrayBuffer(); })
      .then((buf) => {
        const n = new Uint32Array(buf, 0, 1)[0];
        let at = 4 + n * 4;
        frames = [...new Uint32Array(buf, 4, n)].map((size) => { at += size; return new Blob([new Uint8Array(buf, at - size, size)], { type: 'image/webp' }); });
      })
      .catch((err) => console.warn(err)); // the still photograph stays
  }, { rootMargin: '80% 0px' });
  near.observe(box);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(box);

  play.addEventListener('click', () => setPlaying(!playing));
  stage.addEventListener('pointerdown', (e) => { if (e.button || !frames) return; d = { x: e.clientX, pos, id: e.pointerId }; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id || Math.abs(e.clientX - d.x) < 4) return;
    setPlaying(false);
    pos = d.pos - ((e.clientX - d.x) / (stage.clientWidth * 1.6)) * frames.length;
  });
  const end = () => { d = null; };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  stage.addEventListener('keydown', (e) => {
    if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || !frames) return;
    setPlaying(false);
    pos += e.key === 'ArrowRight' ? 1 : -1;
    e.preventDefault();
  });
}

/* ---------- entry ---------- */
export function createTorxa(section, { ticker, lenis, reduced, finePointer, webgl }) {
  const $ = (s) => section.querySelector(s);
  initTurntable($('.tx-spin'), ticker, reduced);
  // without WebGL the drawings and renders already in the page stay
  if (!webgl) return;
  section.classList.add('is-live');
  const stage = createStage(ticker);
  initLava($('.p-open'), stage, reduced);
  createSimulation($('.tx-sim'), stage, { reduced, dragToTurn, newTurn, resting });
  initCatalogue($('.tx-cat'), stage, { reduced, lenis });
  initFreeze($('.tx-freeze'), stage, reduced);
  createMaker($('.tx-maker'), stage, { reduced, finePointer, loadModel, floorRing, ramp: RAMP, strutShader: SLEEVE_FS });
}
