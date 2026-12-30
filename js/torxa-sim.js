// TORXA: the wax simulation in three views. Movement: seven parcels of wax on a heat cycle. Trace: their
// paths drawn on the sleeve surface outside the glass. Form: one complete loop of the trace, frozen.
// Nothing is simulated here: the loop is baked into assets/torxa/flow.bin (tools/torxa_bake.mjs) and only played
// back, because working it out live kept the computer busy without a break. Units are millimetres.
import * as THREE from 'three';
import { unpack, createSurface, MAX_POINTS, PATH } from './torxa-flow.js';
import { bytes, fromBase64 } from './device.js';
import { t as tr } from './i18n.js';

const LOOP = 15, FILE = 'assets/torxa/flow';
const CYC = [1, 1, 2, 1, 1, 2, 1], // rounds each parcel makes in one loop, and where in its round it starts
  PH = [0, 0.43, 0.15, 0.71, 0.29, 0.62, 0.86];
const Y0 = 174.5, Y1 = 686;
const sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/* the sleeve surface outside the glass, profiled like the diagram's column: wide top band, waist, splayed feet */
const shellR = (y) => {
  const h = (y - Y0) / (Y1 - Y0);
  return 68 - 11 * Math.exp(-(((h - 0.58) / 0.17) ** 2)) + 14 * sm(0.22, 0, h) + 4 * sm(0.85, 1, h);
};

/* ---------- the trace: what an ellipsoid leaves behind when it is drawn along a path ---------- */
// the ellipsoid of a parcel at the point `p` of its round: centre and radii; `k` is the thickness of the line
function bead(paths, b, p, k) {
  const x = (((p % 1) + 1) % 1) * PATH, i = Math.floor(x), u = x - i, at = (c) => { const v = paths[b * 4 + c]; return v[i] + (v[Math.min(PATH, i + 1)] - v[i]) * u; };
  const a = at(0), y = at(1), R = shellR(y);
  return { c: [Math.cos(a) * R, y, Math.sin(a) * R], r: [at(2) * k, Math.max(at(3) * k * 1.6, 22), at(2) * k] };
}
const ROUND = 18, POINTS = PATH; // sides of a line, and points along it
function sweep(beads, closed) {
  const pos = [], nor = [], idx = [], upTo = [0];
  const put = (e, d) => {
    const n = d.map((v, i) => v / e.r[i]), l = Math.hypot(...n);
    pos.push(...d.map((v, i) => e.c[i] + v * e.r[i]));
    nor.push(...n.map((v) => v / l));
  };
  // the last point of a ring joins the first, so no light gets through a seam
  const quad = (a, b, j) => { const n = (j + 1) % ROUND; idx.push(a + j, a + n, b + j, b + j, a + n, b + n); };
  const ball = (e) => {
    const s = pos.length / 3, rows = 7;
    for (let i = 0; i <= rows; i++) for (let j = 0; j < ROUND; j++) {
      const a = (i / rows) * Math.PI, b = (j / ROUND) * 2 * Math.PI;
      put(e, [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]);
    }
    for (let i = 0; i < rows; i++) for (let j = 0; j < ROUND; j++) quad(s + i * ROUND, s + (i + 1) * ROUND, j);
  };
  let side = [1, 0, 0], before = -1;
  beads.forEach((e, i) => {
    const a = beads[i ? i - 1 : closed ? beads.length - 2 : 0], b = beads[i < beads.length - 1 ? i + 1 : closed ? 1 : i];
    // where the ellipsoid touches the tube it leaves is a circle across the path, seen in the ellipsoid's own measure
    const t = new THREE.Vector3(...b.c.map((v, k) => (v - a.c[k]) / e.r[k])).normalize();
    const u = new THREE.Vector3(...side).addScaledVector(t, -t.dot(new THREE.Vector3(...side))).normalize(), w = t.clone().cross(u);
    side = u.toArray();
    const s = pos.length / 3;
    for (let j = 0; j < ROUND; j++) { const q = (j / ROUND) * 2 * Math.PI; put(e, u.clone().multiplyScalar(Math.cos(q)).addScaledVector(w, Math.sin(q)).toArray()); }
    if (before >= 0) for (let j = 0; j < ROUND; j++) quad(before, s, j);
    before = s;
    if (!closed && i % 16 === 0) ball({ c: e.c, r: e.r.map((v) => v * 0.975) }); // keeps the sharp turns round
    upTo.push(idx.length);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  g.upTo = upTo; // how much of it is drawn after each point of the path
  return g;
}
const band = (y, w) => sweep([...Array(97).keys()].map((i) => { const a = ((i % 96) / 96) * 2 * Math.PI, R = shellR(y); return { c: [Math.cos(a) * R, y, Math.sin(a) * R], r: [w, w * 0.8, w] }; }), true);

/* shading: three tones by height, lit like the sleeves */
const VS3 = `varying vec3 vN;varying vec3 vV;varying float vY;void main(){vec4 w=modelMatrix*vec4(position,1.);vY=w.y;vec4 mv=viewMatrix*w;vN=normalize(normalMatrix*normal);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`;
const FS3 = `uniform vec3 ca,cb,cc;varying vec3 vN;varying vec3 vV;varying float vY;void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 v=normalize(vV);
 float d=dot(n,normalize(vec3(-.45,.65,.6)))*.5+.5,f=pow(max(dot(n,v),0.),.7),h=clamp((vY-175.)/510.,0.,1.);
 vec3 base=mix(mix(ca,cb,smoothstep(0.,.55,h)),cc,smoothstep(.5,1.,h));vec3 c=base*(.32+.78*d)*(.62+.45*f)+vec3(.05)*pow(1.-f,3.);gl_FragColor=vec4(c,1.);}`;

// the shader writes its colours straight out, so they are kept as they are written here
const tone = (h) => new THREE.Color().setStyle(h, THREE.LinearSRGBColorSpace);
const toned = (a, b, c) =>
  new THREE.ShaderMaterial({
    vertexShader: VS3,
    fragmentShader: FS3,
    uniforms: { ca: { value: tone(a) }, cb: { value: tone(b) }, cc: { value: tone(c) } },
    side: THREE.DoubleSide,
  });

export function createSimulation(box, stage, { reduced, dragToTurn, newTurn, resting }) {
  const canvas = box.querySelector('canvas'),
    status = box.querySelector('.tx-sim__status');
  const turn = newTurn(0.6, 0.16);
  dragToTurn(canvas, turn, { min: -0.3 });
  let flow = null,
    sim = null,
    said = '';
  const say = (text) => { if (text !== said) status.textContent = said = text; };

  function build() {
    const wax = new THREE.BufferGeometry(), surface = createSurface(flow.volumes);
    for (const name of ['position', 'normal']) wax.setAttribute(name, new THREE.BufferAttribute(surface[name], 3).setUsage(THREE.DynamicDrawUsage));
    wax.setIndex(new THREE.BufferAttribute(surface.index, 1).setUsage(THREE.DynamicDrawUsage));
    const scenes = [new THREE.Scene(), new THREE.Scene(), new THREE.Scene()];
    const add = (k, geometry, material) => { const m = new THREE.Mesh(geometry, material); m.frustumCulled = false; scenes[k].add(m); return m; };
    const blue = toned('#2f7fb8', '#6ac7e0', '#9fdcee'), lime = toned('#8e9a1c', '#c9d634', '#e2f04a');
    add(0, wax, toned('#2a2370', '#3a86c8', '#1e9ea0'));

    /* trace and form: the same seven paths, thin and growing, thick and whole */
    const path = (b, k) => sweep([...Array(POINTS + 1).keys()].map((i) => bead(flow.paths, b, PH[b] + i / POINTS, k)));
    const trails = CYC.map((_, b) => {
      add(2, path(b, 0.5), lime);
      return { line: add(1, path(b, 0.42), blue), tip: add(1, new THREE.SphereGeometry(1, 18, 12), blue) };
    });
    for (const [y, w] of [[Y1 - 8, 12], [Y0 + 6, 11]]) {
      const g = band(y, w);
      add(1, g, blue);
      add(2, g, lime);
    }

    /* the glass */
    const gpts = [];
    const GR = 49.8,
      G0 = 171,
      G1 = 689;
    for (const y of [G0, G1])
      for (let a = 0; a < 64; a++) {
        const t0 = (a / 64) * Math.PI * 2,
          t1 = ((a + 1) / 64) * Math.PI * 2;
        gpts.push(GR * Math.cos(t0), y, GR * Math.sin(t0), GR * Math.cos(t1), y, GR * Math.sin(t1));
      }
    for (let a = 0; a < 8; a++) {
      const t = (a / 8) * Math.PI * 2;
      gpts.push(GR * Math.cos(t), G0, GR * Math.sin(t), GR * Math.cos(t), G1, GR * Math.sin(t));
    }
    const gG = new THREE.BufferGeometry();
    gG.setAttribute('position', new THREE.Float32BufferAttribute(gpts, 3));
    const line = new THREE.LineBasicMaterial({ color: 0x5b5657, transparent: true, opacity: 0.75 });
    scenes.forEach((s) => s.add(new THREE.LineSegments(gG, line)));
    /* ghost of the wax inside the trace view */
    add(1, wax, new THREE.MeshBasicMaterial({ color: 0x3a86c8, transparent: true, opacity: 0.35, depthWrite: false }));
    return { wax, surface, scenes, trails, shown: -1, cam: new THREE.PerspectiveCamera(24, 1, 10, 8000) };
  }

  function show(t) {
    if (t === sim.shown) return;
    sim.shown = t;
    const { wax, surface } = sim;
    surface.at(t);
    // only the points in use go to the graphics chip
    for (const [a, n] of [[wax.attributes.position, surface.points * 3], [wax.attributes.normal, surface.points * 3], [wax.index, surface.count]]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n);
      a.needsUpdate = true;
    }
    wax.setDrawRange(0, surface.count);
    sim.trails.forEach(({ line, tip }, b) => {
      const gone = Math.min(1, t * CYC[b]), e = bead(flow.paths, b, PH[b] + t * CYC[b], 0.42);
      line.geometry.setDrawRange(0, line.geometry.upTo[Math.floor(gone * POINTS) + 1]);
      tip.position.set(...e.c);
      tip.scale.set(...e.r);
    });
    say(tr('Baked simulation, one loop in 15 s · trace #% drawn').replace('#', Math.round(t * 100)));
  }

  stage.add({
    canvas,
    near: () => {
      say(tr('Loading the simulation…'));
      bytes(`${FILE}.bin`, () => fetch(`${FILE}.json`).then((r) => { if (!r.ok) throw new Error(`${FILE} ${r.status}`); return r.json(); }).then((j) => fromBase64(j.data)))
        .then((buf) => {
          flow = unpack(buf);
          // a few milliseconds at a time, while the section is still on its way
          const more = () => {
            if (!flow.step(5)) { setTimeout(more, 12); return; }
            sim = build();
            box.classList.add('is-ready');
          };
          more();
        })
        .catch((err) => { console.warn('TORXA simulation', err); say(tr('The simulation could not be loaded.')); });
    },
    ready: () => !!sim,
    draw(renderer, w, h, now, dt) {
      show(reduced ? 0.4 : (now / 1000 / LOOP) % 1);
      if (!reduced && resting(turn, now)) turn.yaw += dt * 0.00025;
      const vw = w / 3,
        asp = vw / h,
        cam = sim.cam;
      cam.aspect = asp;
      cam.updateProjectionMatrix();
      const v = THREE.MathUtils.degToRad(cam.fov) / 2,
        hh = Math.atan(Math.tan(v) * asp),
        d = Math.max(300 / Math.tan(v), 98 / Math.tan(hh)) * 1.04;
      cam.position.set(
        Math.sin(turn.yaw) * Math.cos(turn.pitch) * d,
        430 + Math.sin(turn.pitch) * d,
        Math.cos(turn.yaw) * Math.cos(turn.pitch) * d,
      );
      cam.lookAt(0, 430, 0);
      sim.scenes.forEach((scene, k) => {
        renderer.setViewport(vw * k, 0, vw, h);
        renderer.setScissor(vw * k, 0, vw, h);
        renderer.render(scene, cam);
      });
    },
  });
}
