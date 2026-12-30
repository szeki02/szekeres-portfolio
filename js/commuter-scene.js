// The city of the commuter simulation in 3D: the ground, the streets, the houses and the two campuses. It is drawn only
// when the camera moves; the people travel over it on a second canvas (js/commuters.js), placed with point().
// Scene axes: x east, y up, z south, metres from Building O. Heights of the ground are drawn 1.5 times, as in the simulation.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { light, release } from './device.js';

const EX = 1.5, FOV = 36, TAN = Math.tan(FOV * Math.PI / 360);
const BACK = [21, 21, 21];
// ground colour by height above the sea
const RAMP = [[100, [30, 33, 31]], [200, [36, 38, 34]], [280, [43, 42, 38]], [360, [50, 47, 42]], [460, [60, 55, 48]], [640, [74, 67, 58]]];
const HOUSE = [104, 101, 97], HOUSE_Q = [101, 116, 106], LAKE = [34, 50, 62], CAMPUS = [214, 38, 42], O = [242, 138, 0];
// colours go to the screen as they are written here
const raw = ([r, g, b]) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.LinearSRGBColorSpace);

function grid(g) {
  const z = new Float32Array(g.z.length);
  let v = 0;
  g.z.forEach((d, i) => { v += d; z[i] = v / 10; });
  const x1 = g.x0 + (g.nx - 1) * g.dx, y1 = g.y0 + (g.ny - 1) * g.dx;
  return {
    ...g, z, x1, y1,
    has: (x, y) => x >= g.x0 && y >= g.y0 && x <= x1 && y <= y1,
    // the height on the drawn triangles, so that what lies on the ground neither sinks nor floats
    at(x, y) {
      const fx = Math.min(Math.max((x - g.x0) / g.dx, 0), g.nx - 1.001), fy = Math.min(Math.max((y - g.y0) / g.dx, 0), g.ny - 1.001);
      const i = fx | 0, j = fy | 0, u = fx - i, w = fy - j, k = j * g.nx + i;
      const b = z[k + 1], c = z[k + g.nx];
      return u + w <= 1 ? z[k] + u * (b - z[k]) + w * (c - z[k]) : z[k + g.nx + 1] + (1 - u) * (c - z[k + g.nx + 1]) + (1 - w) * (b - z[k + g.nx + 1]);
    },
  };
}
const absolute = (d) => { const out = []; let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; out.push([x, y]); } return out; };

export function createScene(canvas, D, G) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 1, 1e5);
  scene.background = raw(BACK);
  scene.fog = new THREE.Fog(0, 1, 2);
  scene.fog.color.copy(scene.background);

  const near = grid(G.near), far = grid(G.far), ZO = near.at(0, 0);
  const height = (x, y) => ((near.has(x, y) ? near : far).at(x, y) - ZO) * EX;

  scene.add(new THREE.HemisphereLight(raw([255, 255, 255]), raw([120, 112, 104]), 1.9));
  const sun = new THREE.DirectionalLight(raw([255, 250, 240]), 2.1);
  sun.position.set(-900, 1000, 700);
  scene.add(sun);
  if (!light) {      // the houses round the campuses throw a shadow; drawn once, nothing moves
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    sun.castShadow = true;
    sun.target.position.set(200, 0, -100); sun.position.add(sun.target.position); scene.add(sun.target);
    sun.shadow.mapSize.setScalar(4096);
    Object.assign(sun.shadow.camera, { left: -1100, right: 1100, top: 1100, bottom: -1100, near: 100, far: 3500 });
    sun.shadow.normalBias = 1.2;
  }

  // the campuses as a picture laid on the ground
  const rings = D.campusRings.map(absolute), all = rings.flat();
  const box = [Math.min(...all.map((p) => p[0])) - 20, Math.min(...all.map((p) => p[1])) - 20, Math.max(...all.map((p) => p[0])) + 20, Math.max(...all.map((p) => p[1])) + 20];
  const pic = document.createElement('canvas');
  pic.width = pic.height = 1024;
  const pc = pic.getContext('2d');
  pc.fillStyle = '#000'; pc.fillRect(0, 0, 1024, 1024); pc.fillStyle = '#fff';
  pc.beginPath();
  rings.forEach((r) => { r.forEach(([x, y], i) => pc[i ? 'lineTo' : 'moveTo']((x - box[0]) / (box[2] - box[0]) * 1024, (box[3] - y) / (box[3] - box[1]) * 1024)); pc.closePath(); });
  pc.fill();
  const mask = new THREE.CanvasTexture(pic);

  const land = (g, hole) => {
    const n = g.nx * g.ny, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = [];
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
      const k = j * g.nx + i, x = g.x0 + i * g.dx, y = g.y0 + j * g.dx, z = g.z[k];
      pos[k * 3] = x; pos[k * 3 + 1] = (z - ZO) * EX; pos[k * 3 + 2] = -y;
      let q = 1;
      while (q < RAMP.length - 1 && z > RAMP[q][0]) q++;
      const [a, ca] = RAMP[q - 1], [b, cb] = RAMP[q], f = Math.max(0, Math.min(1, (z - a) / (b - a)));
      const lake = hole && z < 105.6 && x < 26000 && y < 0 && y > -20800 + (x - 11100) * (x < 11100 ? 0.48 : 0.85);      // Balaton, down to its south shore
      for (let c = 0; c < 3; c++) col[k * 3 + c] = lake ? LAKE[c] / 255 : (ca[c] + (cb[c] - ca[c]) * f) * 1.12 / 255;
      if (i === g.nx - 1 || j === g.ny - 1 || (hole && x > hole.x0 && y > hole.y0 && x + g.dx < hole.x1 && y + g.dx < hole.y1)) continue;
      idx.push(k, k + 1, k + g.nx, k + 1, k + g.nx + 1, k + g.nx);
    }
    // under the city's own grid the coarse one dips away
    if (hole) for (let k = 0; k < n; k++) if (hole.has(pos[k * 3], -pos[k * 3 + 2])) pos[k * 3 + 1] -= 60;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 });
    if (!hole) m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uMask: { value: mask }, uBox: { value: new THREE.Vector4(...box) }, uQ: { value: new THREE.Vector3(...D.quarter) } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = vec2(position.x, -position.z);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt; uniform sampler2D uMask; uniform vec4 uBox; uniform vec3 uQ;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float qd = distance(vAt, uQ.xy) - uQ.z;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.25, .31, .27), .42 * (1. - smoothstep(-.5, .5, qd / max(fwidth(qd), .001))));
          vec2 cu = (vAt - uBox.xy) / (uBox.zw - uBox.xy);
          float cm = texture2D(uMask, cu).r * step(0., cu.x) * step(cu.x, 1.) * step(0., cu.y) * step(cu.y, 1.);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .1, .12), .8 * cm);`);
    };
    else m.onBeforeCompile = (s) => {      // the region fades out before it ends
      s.uniforms.uEnd = { value: new THREE.Vector4(g.x0, g.y0, g.x1, g.y1) };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = vec2(position.x, -position.z);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt; uniform vec4 uEnd;')
        .replace('#include <fog_fragment>', `#include <fog_fragment>
          vec2 rim = min(vAt - uEnd.xy, uEnd.zw - vAt);
          gl_FragColor.rgb = mix(vec3(${BACK.map((v) => (v / 255).toFixed(4))}), gl_FragColor.rgb, smoothstep(0., 16000., min(rim.x, rim.y)));`);
    };
    const mesh = new THREE.Mesh(geo, m);
    mesh.receiveShadow = !hole;
    scene.add(mesh);
  };
  land(near); land(far, near);

  // lines follow the ground: cut every 40 m and laid a little above it
  const drape = (P, xa, ya, xb, yb, up) => {
    const s = Math.max(1, Math.ceil(Math.hypot(xb - xa, yb - ya) / 40));
    let x0 = xa, y0 = ya, z0 = height(xa, ya) + up;
    for (let q = 1; q <= s; q++) {
      const x = xa + (xb - xa) * q / s, y = ya + (yb - ya) * q / s, z = height(x, y) + up;
      P.push(x0, z0, -y0, x, z, -y);
      x0 = x; y0 = y; z0 = z;
    }
  };
  const strokes = [];
  const lines = (P, colour, thin, thick) => {
    if (!P.length) return;
    const m = new LineMaterial({ fog: true, linewidth: thin });
    m.color.copy(raw(colour));
    const l = new LineSegments2(new LineSegmentsGeometry().setPositions(P), m);
    l.frustumCulled = false;
    strokes.push({ m, thin, thick });
    scene.add(l);
  };
  const roads = [];
  D.roadLines.forEach((r) => absolute(r).forEach((p, i, a) => { if (i) drape(roads, ...a[i - 1], ...p, 1.2); }));
  lines(roads, [84, 82, 78], 0.7, 1.4);
  const flows = [10, 50, 200, 600, Infinity].map(() => []);
  for (let i = 0; i < D.flowList.length; i += 5) {
    const n = D.flowList[i + 4], c = n < 10 ? 0 : n < 50 ? 1 : n < 200 ? 2 : n < 600 ? 3 : 4;
    drape(flows[c], D.flowList[i], D.flowList[i + 1], D.flowList[i + 2], D.flowList[i + 3], 1.6 + c * 0.3);
  }
  [[0.6, 92], [1, 112], [1.8, 134], [3, 156], [4.6, 180]].forEach(([w, v], i) => lines(flows[i], [v, v - 2, v - 6], w, w * 1.5));
  const edge = [];
  rings.forEach((r) => r.forEach((p, i) => { const q = r[(i + 1) % r.length]; if (p[0] !== q[0] || p[1] !== q[1]) drape(edge, ...p, ...q, 3.4); }));
  lines(edge, [255, 50, 56], 1.4, 2.4);

  // houses: walls and a flat roof, from a little below the lowest corner of the ground
  const pos = [], col = [], tops = [];
  const house = (pts, h, c) => {
    pts = pts.filter((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.abs(p[0] - q[0]) > .01 || Math.abs(p[1] - q[1]) > .01; });
    if (pts.length < 3) return 0;
    let area = 0, low = 1e9, high = -1e9, sum = 0;
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], z = height(p[0], p[1]); area += p[0] * q[1] - q[0] * p[1]; low = Math.min(low, z); high = Math.max(high, z); sum += z; });
    if (area < 0) pts.reverse();
    const z0 = low - 1.5, z1 = Math.max(sum / pts.length + h, high + 2.5), from = pos.length;
    pts.forEach(([ax, ay], i) => {
      const [bx, by] = pts[(i + 1) % pts.length];
      pos.push(ax, z0, -ay, bx, z0, -by, bx, z1, -by, ax, z0, -ay, bx, z1, -by, ax, z1, -ay);
    });
    THREE.ShapeUtils.triangulateShape(pts.map(([x, y]) => new THREE.Vector2(x, y)), []).forEach((t) => {
      const [a, b, d] = t.map((i) => pts[i]);
      const turn = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
      (turn < 0 ? [a, d, b] : [a, b, d]).forEach((p) => pos.push(p[0], z1, -p[1]));
    });
    for (let i = from; i < pos.length; i += 3) col.push(...c);
    return z1;
  };
  const [qx, qy, qr] = D.quarter;
  D.houses.forEach((b, i) => {
    const pts = absolute(b), x = pts.reduce((s, p) => s + p[0], 0) / pts.length, y = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    if (D.faculty.some((f) => Math.hypot(f.x - x, f.y - y) < 12)) return;      // drawn below, in its own colour
    house(pts, G.h[i] / 10, Math.hypot(x - qx, y - qy) < qr ? HOUSE_Q : HOUSE);
  });
  D.faculty.forEach((f, i) => { tops[i] = house(absolute(f.p), G.fh[i], i === D.o ? O : CAMPUS); });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Uint8BufferAttribute(col, 3, true));
  const houses = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  houses.castShadow = houses.receiveShadow = true;
  houses.frustumCulled = false;
  scene.add(houses);

  const vp = new THREE.Matrix4(), M = vp.elements, target = new THREE.Vector3();
  let W = 1, H = 1, dist = 1;
  return {
    height, tops,
    resize(w, h, r) { W = w; H = h; renderer.setPixelRatio(r); renderer.setSize(w, h, false); camera.aspect = w / h; },
    // eye: the point in the middle (x, y), pixels per metre there (k), the bearing it is seen from (az) and how steeply (el)
    look(eye) {
      dist = H / (2 * TAN * eye.k);
      target.set(eye.x, height(eye.x, eye.y), -eye.y);
      const p = camera.position.set(-Math.sin(eye.az) * Math.cos(eye.el), Math.sin(eye.el), Math.cos(eye.az) * Math.cos(eye.el)).multiplyScalar(dist).add(target);
      p.y = Math.max(p.y, height(p.x, -p.z) + 4);      // never inside a hill
      camera.near = dist * 0.04; camera.far = dist * 9 + 4000;
      camera.lookAt(target);
      camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      scene.fog.near = dist * 1.3; scene.fog.far = dist * 4.2 + 600;
      const f = Math.max(0, Math.min(1, (eye.k - 0.25) / 0.5));
      strokes.forEach((s) => { s.m.linewidth = s.thin + (s.thick - s.thin) * f; });
    },
    draw() { renderer.render(scene, camera); },
    // where a point `up` metres above the ground is on the screen; false behind the camera or lost in the distance.
    // out.s: how large things are there, 1 in the middle of the view
    point(x, y, up, out) { return this.place(x, height(x, y) + up, y, out); },
    place(x, z, y, out) {
      const w = M[3] * x + M[7] * z - M[11] * y + M[15];
      if (w < camera.near || w > scene.fog.far * 0.8) return false;
      out.x = ((M[0] * x + M[4] * z - M[8] * y + M[12]) / w + 1) / 2 * W;
      out.y = (1 - (M[1] * x + M[5] * z - M[9] * y + M[13]) / w) / 2 * H;
      out.s = dist / w;
      return true;
    },
    // the point of the ground plane under a place on the screen, as [x, y]
    under(sx, sy, eye) {
      const nx = (2 * sx / W - 1) * TAN * W / H, ny = (1 - 2 * sy / H) * TAN, se = Math.sin(eye.el), ce = Math.cos(eye.el);
      const down = se - ny * ce;
      if (down < 0.12) return [eye.x, eye.y];
      const l = dist * se / down, ahead = l * (ce + ny * se) - dist * ce, side = l * nx;
      return [eye.x + side * Math.cos(eye.az) + ahead * Math.sin(eye.az), eye.y - side * Math.sin(eye.az) + ahead * Math.cos(eye.az)];
    },
    release() { release(renderer, scene, [mask]); },
  };
}
