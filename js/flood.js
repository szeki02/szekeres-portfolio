// The flood of the Design Studio IV life cycle, in two acts. First an ordinary high water, which the building on its
// stilts stands through untouched. Then the one that comes once in 100 years: a wall of water runs down the river, the storm drives waves
// and tree trunks against the stilts, the building holds, strains, and gives way only at the crest.
// Everything here is drawn by one water surface, one set of trunks, one of spray and one of rain, so it stays light.
import * as THREE from 'three';

// all in stages of the timeline (3 = new structure, 4 = decay) and metres above the normal river
export const FLOOD = {
  first: 2.4, rise: [3.0, 3.1],      // the ordinary flood
  crest: 8.4, surge: [3.19, 3.42],   // the once-in-100-years one, up into the rooms, sweeping down the river from one end of the site to the other
  breaks: 3.56,                      // the building gives way from here on (lifecycle.js)
  drain: [3.76, 3.95],
  wall: 11, swell: 1.55,             // how steep the front of the surge stands, and how high its waves run
  speed: 9,                          // how many times faster the river runs at the crest
};
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const drained = (u) => 1 - ease(...FLOOD.drain, u);
// the first act, the second act (0..1 each) and the level over the whole site
const firstAct = (u) => ease(...FLOOD.rise, u) * drained(u);
const secondAct = (u) => ease(...FLOOD.surge, u) * drained(u);
export const floodLevel = (u) => FLOOD.first * firstAct(u) + (FLOOD.crest - FLOOD.first) * secondAct(u);
export const storm = (u) => (0.35 * ease(2.98, 3.1, u) + 0.65 * ease(3.14, 3.3, u)) * (1 - ease(3.74, 3.92, u));
// how far the building leans with the current, in metres at roof height: it takes the blow, holds, and strains
// ever harder until it breaks
export const strain = (u) => (0.18 * ease(3.26, 3.36, u) + 0.42 * ease(3.44, FLOOD.breaks, u)) * (1 - ease(3.6, 3.85, u));

// the shape of the water, shared by the surface, the spray and (in JS below) the trunks.
// ab = metres along and across the current from the upstream corner of the site
const WAVES = /* glsl */`
uniform vec4 uAct;      // first act 0..1, how far the surge has run 0..1, what the drain leaves 0..1, storm 0..1
uniform vec3 uSite;     // the site's length along the current and width across it, the river's normal level
uniform float uFlowT;
float surgeAt(float a) { return smoothstep(0.0, 1.0, (uAct.y * 1.3 - a / uSite.x) / 0.3); }
float ridge(float x) { float s = 1.0 - abs(sin(x)); return s * s; }
float waves(vec2 ab, float amp) {
  float t = uFlowT;
  float x = ab.x - t;
  // the crests wander and swell unevenly, so no two run in step
  float w = sin(ab.y * 0.13 + x * 0.031) * 1.5 + sin(ab.y * 0.29 - x * 0.057 + 2.0) * 0.8 + sin(ab.y * 0.61 + x * 0.11) * 0.3;
  float g = 0.65 + 0.35 * sin(x * 0.043 + ab.y * 0.071) * sin(ab.y * 0.12 - x * 0.02 + 1.0);
  float h = 1.15 * g * ridge(x * 0.11 + w)
          + 0.6 * (1.3 - g) * ridge((x - t * 0.22) * 0.2 - w * 1.3 + 1.7)
          + 0.26 * ridge((x + t * 0.2) * 0.37 + ab.y * 0.21 + w * 1.1 + 4.1)
          + 0.12 * sin((x - t * 0.1) * 0.9 + ab.y * 0.7 + w * 2.0);
  return (h - 0.5) * amp;
}
float waterAt(vec2 ab) {
  float s = surgeAt(ab.x);
  // the front of the surge stands up as a breaking wall
  return (${FLOOD.first.toFixed(2)} * uAct.x + (${(FLOOD.crest - FLOOD.first).toFixed(2)} * s + ${FLOOD.wall.toFixed(1)} * s * (1.0 - s)) * uAct.z)
    + waves(ab, (0.22 * uAct.x + ${FLOOD.swell.toFixed(2)} * s) * uAct.z);
}
`;

// corner: upstream corner of the site; F: downstream; P: across; size: [along, across]; level: normal river level;
// stilts: [x, z] of every post the water can strike; surface: gives the river's own material (lifecycle.js)
export function createFlood({ scene, uniforms, mobile, corner, F, P, size, level, stilts, rand, surface }) {
  const act = { value: new THREE.Vector4(0, 0, 1, 0) }, site = { value: new THREE.Vector3(size[0], size[1], level) };
  const corner2 = { value: corner }, dirs = { value: new THREE.Vector4(F.x, F.y, P.x, P.y) };
  const shared = { uAct: act, uSite: site, uCorner: corner2, uDirs: dirs, uFlowT: uniforms.uFlowT, uClock: uniforms.uClock };
  const PLACE = 'uniform vec2 uCorner;\nuniform vec4 uDirs;\nvec2 toSite(vec2 xz) { vec2 d = xz - uCorner; return vec2(dot(d, uDirs.xy), dot(d, uDirs.zw)); }\n';
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  /* ---- the surface: a grid over the whole site, with walls down to the riverbed where the model is cut ---- */
  {
    const step = mobile ? 1.7 : 1.05, nx = Math.ceil(size[0] / step), ny = Math.ceil(size[1] / step);
    const pos = [], idx = [];
    const put = (a, b, y) => pos.push(corner.x + F.x * a + P.x * b, y, corner.y + F.y * a + P.y * b);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) put(size[0] * i / nx, size[1] * j / ny, 0);
    const at = (i, j) => j * (nx + 1) + i;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) idx.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1));
    const wall = (list) => list.forEach(([i, j], k) => {
      const n = pos.length / 3;
      put(size[0] * i / nx, size[1] * j / ny, 0); put(size[0] * i / nx, size[1] * j / ny, -1);   // y -1: the foot of the wall
      if (k) idx.push(n - 2, n - 1, n, n, n - 1, n + 1);
    });
    const row = (n, f) => Array.from({ length: n + 1 }, (_, k) => f(k));
    wall(row(nx, (i) => [i, 0])); wall(row(nx, (i) => [i, ny])); wall(row(ny, (j) => [0, j])); wall(row(ny, (j) => [nx, j]));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const nrm = new Float32Array(pos.length); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    geo.setIndex(idx);
    const mat = new THREE.MeshStandardMaterial({ color: '#3f5a58', roughness: 0.3, side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared, { uFlood: uniforms.uFlood });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nvarying float vFoot;\nvarying float vDilap;\nvarying float vFade;\n' + WAVES + PLACE)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vRest = transformed; vDilap = 0.0; vFade = 1.0;
          vFoot = -position.y;
          transformed.y = vFoot > 0.5 ? -0.4 : uSite.z + 0.03 + waterAt(toSite(position.xz));`);
      surface(shader);
      shader.fragmentShader = shader.fragmentShader
        .replace('uniform float uFlowT;', '')
        .replace('#include <common>', '#include <common>\nvarying float vFoot;\n' + WAVES + PLACE)
        .replace('// FOAM', `
          vec2 ab = toSite(vRest.xz);
          float sg = surgeAt(ab.x) * uAct.z, hi = waves(ab, 1.0);
          float torn = vnoise(vec2(q.x - uFlowT, q.y) * 0.9) * 0.6 + vnoise(vec2(q.x - uFlowT * 1.1, q.y * 1.4) * 2.3) * 0.4;
          foam = max(foam * (1.0 - 0.35 * sg), smoothstep(0.12, 0.62, hi) * smoothstep(0.3, 0.62, torn) * (0.2 * uAct.x + 0.75 * sg));   // breaking crests
          foam = max(foam, smoothstep(0.35, 1.0, 4.0 * surgeAt(ab.x) * (1.0 - surgeAt(ab.x))) * smoothstep(0.2, 0.6, torn) * uAct.z);   // the surge's front
          foam = max(foam, smoothstep(0.12, 0.5, m) * smoothstep(0.3, 0.62, torn) * sg);   // white water round the stilts
          foam *= 1.0 - smoothstep(0.02, 0.25, vFoot);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.165, 0.115), sg * (0.75 - 0.3 * smoothstep(-0.4, 0.8, hi)));`)
        .replace('#include <normal_fragment_maps>', `
          if (vFoot < 0.001) {
            vec2 sab = toSite(vRest.xz);
            float h0 = waterAt(sab), ha = waterAt(sab + vec2(0.35, 0.0)), hb = waterAt(sab + vec2(0.0, 0.35));
            float g0 = vnoise((sab - vec2(uFlowT, 0.0)) * 1.7), ga = vnoise((sab + vec2(0.35, 0.0) - vec2(uFlowT, 0.0)) * 1.7), gb = vnoise((sab + vec2(0.0, 0.35) - vec2(uFlowT, 0.0)) * 1.7);
            float k = 0.12 * uAct.x;
            vec2 sl = vec2(ha - h0 + (ga - g0) * k, hb - h0 + (gb - g0) * k) / 0.35;
            normal = normalize(mat3(viewMatrix) * vec3(-sl.x * uDirs.x - sl.y * uDirs.z, 1.0, -sl.x * uDirs.y - sl.y * uDirs.w));
          } else {
            normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
            diffuseColor.rgb *= 1.0 - 0.45 * vFoot;
          }`);
    };
    mat.customProgramCacheKey = () => 'flood-surface';
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  /* ---- spray: every blow of the water against a post throws up a burst ---- */
  let spray = null;
  if (stilts.length) {
    const per = mobile ? 26 : 48, posts = Math.min(stilts.length, mobile ? 44 : 80);
    const base = [], seed = [];
    for (let k = 0; k < posts; k++) {
      const [x, z] = stilts[Math.floor((k + 0.5) * stilts.length / posts)], beat = rand();
      for (let n = 0; n < per; n++) { base.push(x, 0, z); seed.push(beat + rand() * 0.12, rand(), rand(), rand()); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(base, 3));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { ...shared, uPx: { value: 1 } },
      vertexShader: 'uniform float uClock;\nuniform float uPx;\nattribute vec4 aSeed;\nvarying float vA;\n' + WAVES + PLACE + `
        void main() {
          float beat = uClock * 0.75 + aSeed.x, t = fract(beat), n = floor(beat);
          float force = 0.45 + 0.55 * fract(sin(n * 12.9 + position.x) * 4375.5);   // no two blows alike
          vec2 ab = toSite(position.xz);
          float sg = surgeAt(ab.x) * uAct.z * smoothstep(0.3, 0.8, uAct.w);
          float s = t * 1.33, up = (4.5 + 9.0 * aSeed.y) * force;
          vec3 p = position;
          vec2 out2 = uDirs.xy * (aSeed.z * 7.0 - 2.8) + uDirs.zw * (aSeed.w - 0.5) * 7.0;
          p.xz += -uDirs.xy * 0.5 + out2 * s * force;
          p.y = uSite.z + waterAt(ab) + up * s - 4.9 * s * s;
          float mist = step(0.78, fract(aSeed.z * 7.3 + aSeed.w * 3.1));   // most of it droplets, some of it a haze
          vA = sg * (1.0 - smoothstep(0.55, 1.0, t)) * smoothstep(0.0, 0.05, t) * (mist > 0.5 ? 0.13 : 0.6);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          if (sg < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = uPx * (mist > 0.5 ? 1.4 + 1.2 * aSeed.w + t * 2.6 : 0.2 + 0.3 * aSeed.w * aSeed.w + t * 0.12) / gl_Position.w;
        }`,
      fragmentShader: `varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(0.56, 0.55, 0.51, vA * smoothstep(1.0, 0.25, d));
          #include <colorspace_fragment>
        }`,
    });
    spray = new THREE.Points(geo, mat);
    spray.frustumCulled = false;
    group.add(spray);
  }

  /* ---- rain, slanting downstream ---- */
  {
    const n = mobile ? 750 : 1800, pos = new Float32Array(n * 6), end = new Float32Array(n * 2);
    for (let k = 0; k < n; k++) {
      const a = rand(), b = rand(), y = rand();
      pos.set([a, y, b, a, y, b], k * 6);
      end[k * 2 + 1] = 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: shared,
      vertexShader: 'uniform float uClock;\nattribute float aEnd;\nvarying float vA;\nuniform vec4 uAct;\nuniform vec3 uSite;\n' + PLACE + `
        void main() {
          float fall = fract(position.y - uClock * (0.75 + 0.2 * position.x));
          float y = fall * 42.0 + aEnd * 1.7;
          vec2 ab = position.xz * uSite.xy + vec2((1.0 - fall) * 14.0 - aEnd * 0.6, 0.0);
          vA = uAct.w * (0.12 + 0.26 * aEnd);
          vec2 xz = uCorner + uDirs.xy * ab.x + uDirs.zw * ab.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(xz.x, uSite.z + y, xz.y, 1.0);
        }`,
      fragmentShader: 'varying float vA;\nvoid main() { gl_FragColor = vec4(0.72, 0.76, 0.8, vA); }',
    });
    const mesh = new THREE.LineSegments(geo, mat);
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  /* ---- tree trunks: some race past, some are driven against the stilts and pile up there until the building goes ---- */
  const logs = [];
  const toAB = (x, z) => [(x - corner.x) * F.x + (z - corner.y) * F.y, (x - corner.x) * P.x + (z - corner.y) * P.y];
  const posts = stilts.map(([x, z]) => toAB(x, z));
  const free = (b) => posts.every((p) => Math.abs(p[1] - b) > 2.2);
  for (let k = 0, tries = 0; k < (mobile ? 22 : 40) && tries < 600; tries++) {
    const b = 3 + rand() * (size[1] - 6);
    if (!free(b)) continue;
    logs.push({ a: rand() * size[0], b, len: 4 + rand() * 8, r: 0.2 + rand() * 0.26, yaw: (rand() - 0.5) * 0.9, seed: rand() * 6.28, pace: 0.85 + rand() * 0.25 });
    k++;
  }
  // the posts that meet the current first: nothing stands within 9 m upstream of them
  const front = posts.filter((p) => !posts.some((q) => q !== p && Math.abs(q[1] - p[1]) < 1.2 && p[0] - q[0] > 0.8 && p[0] - q[0] < 9));
  for (let k = 0; k < Math.min(front.length, mobile ? 10 : 16); k++) {
    const p = front[Math.floor((k + 0.5) * front.length / Math.min(front.length, mobile ? 10 : 16))], r = 0.2 + rand() * 0.18;
    logs.push({ a: p[0] - r - 0.35 - rand() * 0.5, b: p[1] + (rand() - 0.5) * 1.5, len: 4 + rand() * 5, r, yaw: Math.PI / 2 + (rand() - 0.5) * 0.6, seed: rand() * 6.28, hit: 0.03 + rand() * 0.12, go: rand() * 0.06 });
  }
  const trunk = new THREE.CylinderGeometry(0.75, 1, 1, 7, 1).rotateZ(Math.PI / 2);
  const trunks = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: '#5d4630', roughness: 0.95, flatShading: true }), logs.length);
  trunks.frustumCulled = false;
  trunks.castShadow = trunks.receiveShadow = true;
  group.add(trunks);

  // the same water as in WAVES
  const ridge = (x) => { const s = 1 - Math.abs(Math.sin(x)); return s * s; };
  const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
  const surgeAt = (a) => smooth((act.value.y * 1.3 - a / size[0]) / 0.3);
  function waterAt(a, b) {
    const s = surgeAt(a), t = uniforms.uFlowT.value, A = act.value, x = a - t, sin = Math.sin;
    const w = sin(b * 0.13 + x * 0.031) * 1.5 + sin(b * 0.29 - x * 0.057 + 2) * 0.8 + sin(b * 0.61 + x * 0.11) * 0.3;
    const g = 0.65 + 0.35 * sin(x * 0.043 + b * 0.071) * sin(b * 0.12 - x * 0.02 + 1);
    const h = 1.15 * g * ridge(x * 0.11 + w) + 0.6 * (1.3 - g) * ridge((x - t * 0.22) * 0.2 - w * 1.3 + 1.7) + 0.26 * ridge((x + t * 0.2) * 0.37 + b * 0.21 + w * 1.1 + 4.1) + 0.12 * sin((x - t * 0.1) * 0.9 + b * 0.7 + w * 2);
    return FLOOD.first * A.x + ((FLOOD.crest - FLOOD.first) * s + FLOOD.wall * s * (1 - s)) * A.z + (h - 0.5) * (0.22 * A.x + FLOOD.swell * s) * A.z;
  }
  const m4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), at = new THREE.Vector3(), sc = new THREE.Vector3();
  const heading = Math.atan2(-F.y, F.x);
  function moveLogs(u, t) {
    logs.forEach((l, i) => {
      let { a, b, yaw } = l, show = 1;
      if (l.hit === undefined) {
        a = (l.a + uniforms.uFlowT.value * l.pace) % size[0];
        show = ease(3.03, 3.12, u) * ease(0, 7, Math.min(a, size[0] - a));
        yaw += Math.sin(t * 0.7 + l.seed) * 0.25;
      } else {
        // arrives behind the surge, slams home, stays pinned; swept on once the building breaks
        const come = ease(3.24 + l.hit, 3.3 + l.hit, u), gone = Math.max(0, (u - FLOOD.breaks - l.go) / 0.2);
        a += -45 * (1 - come) + 70 * gone * gone;
        yaw += (1 - come) * 1.2 + gone * 2 + Math.sin(t * 2.3 + l.seed) * 0.05;
        show = ease(0, 0.2, come) * (1 - ease(0.7, 1, gone));
      }
      show *= 1 - ease(3.82, 3.92, u);
      at.set(corner.x + F.x * a + P.x * b, level + waterAt(a, b) - l.r * 0.2, corner.y + F.y * a + P.y * b);
      eul.set(t * (l.hit === undefined ? 0.5 : 0) + l.seed, heading + yaw, Math.sin(t * 1.6 + l.seed) * 0.09);
      sc.set(l.len * show, l.r * show, l.r * show);
      trunks.setMatrixAt(i, m4.compose(at, quat.setFromEuler(eul), sc));
    });
    trunks.instanceMatrix.needsUpdate = true;
  }

  // drawn for its first frames too, below the riverbed, so its shaders are ready before the water comes
  let warm = 3;
  return {
    update(u, camera, height) {
      const wet = u > FLOOD.rise[0] && u < FLOOD.drain[1];
      group.visible = wet || warm > 0;
      if (!group.visible) return;
      if (!wet) warm--;
      group.position.y = wet ? 0 : -60;
      const run = Math.min(1, Math.max(0, (u - FLOOD.surge[0]) / (FLOOD.surge[1] - FLOOD.surge[0])));
      act.value.set(firstAct(u), run, drained(u), storm(u));
      if (spray) spray.material.uniforms.uPx.value = height * camera.projectionMatrix.elements[5] * 0.5;
      moveLogs(u, uniforms.uClock.value);
    },
  };
}
