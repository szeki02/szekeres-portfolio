// TORXA: the wax simulation in three views. Movement: seven parcels of wax on a heat cycle. Trace: their
// paths drawn on the sleeve surface outside the glass. Form: one complete loop of the trace, frozen.
// A port of the wax_parcels network in the Houdini file; units are metres, as there.
import * as THREE from 'three';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';

/* noise as in the VEX: loopn = (noise(circle in time) - .5) * 3 */
const PM = new Uint8Array(512);
{
  const p = [...Array(256).keys()];
  let s = 11;
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) PM[i] = p[i & 255];
}
const fd = (t) => t * t * t * (t * (t * 6 - 15) + 10),
  lp = (a, b, t) => a + (b - a) * t;
const gr = (h, x, y, z) => {
  h &= 15;
  const u = h < 8 ? x : y,
    v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return (h & 1 ? -u : u) + (h & 2 ? -v : v);
};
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
    A = PM[X] + Y,
    AA = PM[A] + Z,
    AB = PM[A + 1] + Z,
    B = PM[X + 1] + Y,
    BA = PM[B] + Z,
    BB = PM[B + 1] + Z;
  return lp(
    lp(lp(gr(PM[AA], x, y, z), gr(PM[BA], x - 1, y, z), u), lp(gr(PM[AB], x, y - 1, z), gr(PM[BB], x - 1, y - 1, z), u), v),
    lp(
      lp(gr(PM[AA + 1], x, y, z - 1), gr(PM[BA + 1], x - 1, y, z - 1), u),
      lp(gr(PM[AB + 1], x, y - 1, z - 1), gr(PM[BB + 1], x - 1, y - 1, z - 1), u),
      v,
    ),
    w,
  );
}
const loopn = (p, seed, freq) => {
  const a = 2 * Math.PI * p,
    x = Math.cos(a) * freq + seed * 3.17,
    y = Math.sin(a) * freq + seed * 1.71,
    z = seed * 5.3;
  return [pn(x, y, z) * 1.5, pn(x + 19.1, y + 7.3, z + 2.2) * 1.5, pn(x + 3.7, y + 29.9, z - 4.1) * 1.5];
};
const sm = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const RIN = 0.046,
  Y0 = 0.1745,
  Y1 = 0.686,
  YLO = Y0 + 0.016,
  YHI = Y1 - 0.06;
const CYC = [1, 1, 2, 1, 1, 2, 1],
  PH = [0, 0.43, 0.15, 0.71, 0.29, 0.62, 0.86],
  RB = [0.03, 0.022, 0.016, 0.034, 0.02, 0.014, 0.026],
  TH = [0.3, 2.1, 4, 5.2, 1.2, 3.1, 4.6];
/* the sleeve surface outside the glass, profiled like the diagram's column: wide top band, waist, splayed feet */
const shellR = (y) => {
  const h = (y - Y0) / (Y1 - Y0);
  return 0.068 - 0.011 * Math.exp(-(((h - 0.58) / 0.17) ** 2)) + 0.014 * sm(0.22, 0, h) + 0.004 * sm(0.85, 1, h);
};
const rings = () => {
  const B = [];
  for (const [y, w] of [
    [Y1 - 0.008, 0.012],
    [Y0 + 0.006, 0.011],
  ])
    for (let i = 0; i < 110; i++) {
      const a = (i / 110) * 2 * Math.PI,
        R = shellR(y);
      B.push([Math.cos(a) * R, y, Math.sin(a) * R, w, w * 0.8, w, 1]);
    }
  return B;
};
/* returns balls [x,y,z,sx,sy,sz,w] in metres, exactly the wax_parcels recipe (orientation omitted) */
function parcels(t, core) {
  const B = [];
  const ball = (x, y, z, sx, sy, sz, w) => B.push([x, y, z, sx, sy, sz, w]);
  if (!core) {
    const pp = (t * 2) % 1;
    ball(0, Y0 + 0.01, 0, 0.032, 0.026, 0.032, 1);
    for (let i = 0; i < 12; i++) {
      const a = (i * 2 * Math.PI) / 12 + 0.3,
        rr = i % 2 ? 0.03 : 0.018,
        n = loopn(pp, 40 + i, 1.4);
      ball(Math.cos(a) * rr, Y0 + 0.012 + n[1] * 0.007, Math.sin(a) * rr, 0.022, 0.022 + n[0] * 0.006, 0.022, 1);
    }
  }
  for (let b = 0; b < 7; b++) {
    const p = (t * CYC[b] + PH[b]) % 1;
    let y, s, st, dir;
    if (p < 0.12) {
      const u = p / 0.12;
      y = lp(YLO, YLO + 0.03, sm(0, 1, u));
      s = lp(0.45, 0.9, u);
      st = 1;
      dir = 0;
    } else if (p < 0.48) {
      const u = (p - 0.12) / 0.36;
      y = lp(YLO + 0.03, YHI, sm(0, 1, u));
      s = lp(0.9, 1, u);
      st = 1 + 0.6 * Math.sin(Math.PI * u);
      dir = Math.sin(Math.PI * u);
    } else if (p < 0.62) {
      const u = (p - 0.48) / 0.14;
      y = YHI + 0.012 * Math.sin(Math.PI * u);
      s = 1;
      st = 1 - 0.2 * Math.sin(Math.PI * u);
      dir = 0;
    } else if (p < 0.94) {
      const u = (p - 0.62) / 0.32;
      y = lp(YHI, YLO + 0.025, sm(0, 1, u));
      s = lp(1, 0.85, u);
      st = 1 + 0.4 * Math.sin(Math.PI * u);
      dir = -Math.sin(Math.PI * u);
    } else {
      const u = (p - 0.94) / 0.06;
      y = lp(YLO + 0.025, YLO, u);
      s = lp(0.85, 0.45, u);
      st = 1;
      dir = 0;
    }
    const r = RB[b] * s,
      n1 = loopn(p, b * 7.1, 1),
      side = sm(0.48, 0.62, p) - sm(0.92, 1, p),
      a = TH[b] + 1.3 * n1[0] + Math.PI * 0.8 * side,
      rad = Math.max(0, RIN - r * 0.9) * (0.4 + 0.3 * n1[2]);
    const cx = Math.cos(a) * rad,
      cz = Math.sin(a) * rad,
      q = Math.sqrt(st);
    if (core) {
      const R = shellR(y),
        k = core === 2 ? 0.5 : 0.42;
      ball(Math.cos(a) * R, y, Math.sin(a) * R, r * k, Math.max(r * st * k * 1.6, 0.022), r * k, 1);
      continue;
    }
    ball(cx, y, cz, r / q, (r * st) / q, r / q, 1);
    for (let k = 0; k < 3; k++) {
      const o = loopn(p, b * 7.1 + 20 + k * 3, 2.2);
      ball(
        cx + o[0] * r * 0.7,
        y + o[1] * r * 0.7 * st,
        cz + o[2] * r * 0.7,
        (r / q) * 0.68,
        ((r * st) / q) * 0.68,
        (r / q) * 0.68,
        1,
      );
    }
    if (Math.abs(dir) > 0.01) {
      const tl = Math.abs(dir);
      ball(cx, y - Math.sign(dir) * r * q * 0.75, cz, r * 0.55 * tl, r * 0.8 * tl, r * 0.55 * tl, tl);
    }
    const neck = RB[b] * 0.42 * (sm(0.04, 0.1, p) * (1 - sm(0.14, 0.24, p)) + sm(0.84, 0.95, p) * (1 - sm(0.97, 1, p)));
    if (neck > 0.0005)
      for (let k = 1; k <= 2; k++)
        ball(lp(cx * 0.7, cx, k / 3), lp(YLO - 0.004, y, k / 3), lp(cz * 0.7, cz, k / 3), neck, neck * 1.6, neck, 0.85);
  }
  return B;
}
/* grids: one marching-cubes block per view, mapped onto the vessel interior */
const coarse = window.innerWidth <= 700,
  N = coarse ? 48 : 66,
  H = N / 2,
  YC = 0.43,
  YR = 0.265;
let XR = 0.05;
const toI = (x) => (x / XR) * H + H,
  toJ = (y) => ((y - YC) / YR) * H + H;
function splat(F, B, mode, xr) {
  XR = xr;
  const KS = 1 / 0.575;
  for (const b of B) {
    const sx = b[3] * KS,
      sy = b[4] * KS,
      sz = b[5] * KS;
    const i0 = Math.max(1, Math.floor(toI(b[0] - sx))),
      i1 = Math.min(N - 2, Math.ceil(toI(b[0] + sx))),
      j0 = Math.max(1, Math.floor(toJ(b[1] - sy))),
      j1 = Math.min(N - 2, Math.ceil(toJ(b[1] + sy))),
      k0 = Math.max(1, Math.floor(toI(b[2] - sz))),
      k1 = Math.min(N - 2, Math.ceil(toI(b[2] + sz)));
    for (let k = k0; k <= k1; k++) {
      const dz = (((k - H) / H) * XR - b[2]) / sz;
      if (dz * dz >= 1) continue;
      for (let j = j0; j <= j1; j++) {
        const dy = (((j - H) / H) * YR + YC - b[1]) / sy,
          dyz = dy * dy + dz * dz;
        if (dyz >= 1) continue;
        const o = N * N * k + N * j;
        for (let i = i0; i <= i1; i++) {
          const dx = (((i - H) / H) * XR - b[0]) / sx,
            d2 = dx * dx + dyz;
          if (d2 >= 1) continue;
          const v = b[6] * (1 - d2) ** 3;
          if (mode) F[o + i] = Math.max(F[o + i], v);
          else F[o + i] += v;
        }
      }
    }
  }
}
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
const XM = 0.05,
  XS = 0.1,
  LOOP = 15,
  FORM_STEPS = 420,
  TRACE_STEP = 1 / 520;

export function createSimulation(box, stage, { reduced, dragToTurn, newTurn, resting }) {
  const canvas = box.querySelector('canvas'),
    status = box.querySelector('.tx-sim__status');
  const turn = newTurn(0.6, 0.16);
  dragToTurn(canvas, turn, { min: -0.3 });
  let sim = null,
    last = 0,
    loopIndex = -1,
    tPrev = 0;
  function build() {
    const grid = (m, xr) => {
      const o = new MarchingCubes(N, m, false, false, coarse ? 50000 : 100000);
      o.isolation = 0.3;
      o.scale.set(xr * 1000, YR * 1000, xr * 1000);
      o.position.y = YC * 1000;
      o.frustumCulled = false;
      o.reset();
      return o;
    };
    const wax = grid(toned('#2a2370', '#3a86c8', '#1e9ea0'), XM),
      trace = grid(toned('#2f7fb8', '#6ac7e0', '#9fdcee'), XS),
      form = grid(toned('#8e9a1c', '#c9d634', '#e2f04a'), XS);
    const scenes = [new THREE.Scene(), new THREE.Scene(), new THREE.Scene()];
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
    const glass = () =>
      new THREE.LineSegments(gG, new THREE.LineBasicMaterial({ color: 0x5b5657, transparent: true, opacity: 0.75 }));
    scenes[0].add(wax, glass());
    scenes[1].add(trace, glass());
    scenes[2].add(form, glass());
    /* ghost of the live wax inside the trace view */
    const ghost = new THREE.Mesh(
      wax.geometry,
      new THREE.MeshBasicMaterial({ color: 0x3a86c8, transparent: true, opacity: 0.35, depthWrite: false }),
    );
    ghost.scale.copy(wax.scale);
    ghost.position.copy(wax.position);
    ghost.frustumCulled = false;
    scenes[1].add(ghost);
    return {
      wax,
      trace,
      form,
      scenes,
      paths: new Float32Array(N * N * N),
      built: 0,
      done: false,
      cam: new THREE.PerspectiveCamera(24, 1, 10, 8000),
    };
  }
  /* the finished form is accumulated a few milliseconds per frame */
  function freezeForm(budget) {
    const t0 = performance.now();
    if (!sim.built) splat(sim.form.field, rings(), 1, XS);
    while (sim.built < FORM_STEPS && performance.now() - t0 < budget) {
      splat(sim.form.field, parcels(sim.built / FORM_STEPS, 2), 1, XS);
      sim.built++;
    }
    if (sim.built >= FORM_STEPS) {
      sim.done = true;
      sim.form.update();
    }
  }
  function advance(now) {
    const sec = reduced ? LOOP * 0.4 : now / 1000,
      t = (sec / LOOP) % 1,
      li = Math.floor(sec / LOOP);
    sim.wax.reset();
    splat(sim.wax.field, parcels(t, false), 0, XM);
    sim.wax.update();
    if (li !== loopIndex) {
      loopIndex = li;
      sim.paths.fill(0);
      splat(sim.paths, rings(), 1, XS);
      tPrev = reduced ? 0 : Math.max(0, t - TRACE_STEP * 60);
    }
    for (let tt = tPrev; tt <= t; tt += TRACE_STEP) splat(sim.paths, parcels(tt, true), 1, XS);
    tPrev = t;
    sim.trace.reset();
    sim.trace.field.set(sim.paths);
    sim.trace.update();
    status.textContent = sim.done
      ? `Live simulation, one loop in 15 s · trace ${Math.round(t * 100)}% drawn`
      : `Freezing one full loop into the form… ${Math.round((sim.built / FORM_STEPS) * 100)}%`;
  }
  stage.add({
    canvas,
    near: () => {
      sim = build();
      box.classList.add('is-ready');
    },
    ready: () => !!sim,
    draw(renderer, w, h, now, dt) {
      if (!sim.done) freezeForm(10);
      if (now - last > (coarse ? 70 : 45) && !(reduced && sim.done && last > sim.doneAt)) {
        last = now;
        if (sim.done && !sim.doneAt) sim.doneAt = now;
        advance(now);
      }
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
