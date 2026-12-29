// Hero: the actual "Form design cube" (8 interlocking modules exported from the Rhino file)
// rendered like the printed portfolio cover — halftone concrete, stickers, red plinth, carbon weave.
// Modules assemble in their designed sequence and disassemble along the designed exploded stack.
import * as THREE from 'three';
import { STICKERS } from './stickers.js';
import { light, release } from './device.js';

const BG = new THREE.Color('#0e0e0e');
const STICKER_MARK = 0.75;   // alpha of sticker pixels in the render target
const TARGET = 3.9;          // world size of the assembled cube
const STACK_GAIN = 1.25;     // exaggeration of the designed vertical explode offsets
const SPREAD = 0.55;         // extra radial push so every module reads from the iso view
// menu layout, as shares of the view height: the band the pieces spread over, and the column offset
const MENU_BAND = [0.2, 0.16];   // clear of the top / bottom edge
const MENU_COL = 0.12;
const COLOR_GAIN = 1.4;   // the concrete's grain and the halftone darken a color; this brings it back to the one on the label
const GLOW = new THREE.Color('#d3161c');   // the number of the piece picked in the menu turns this red and glows
const MENU_TURN = 0.4;   // how far a piece's number looks past the viewer, in radians, so the piece keeps its depth

/* ---------------- procedural textures ---------------- */
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function concreteTexture() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#cfcbc3';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 20 + Math.random() * 90;
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      const a = Math.random() * 0.09;
      const dark = Math.random() < 0.7;
      grd.addColorStop(0, dark ? `rgba(85,80,72,${a})` : `rgba(255,252,245,${a})`);
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 9000; i++) {
      const v = Math.random() < 0.55 ? 70 + Math.random() * 70 : 225 + Math.random() * 30;
      g.fillStyle = `rgba(${v},${v - 4},${v - 10},${0.15 + Math.random() * 0.5})`;
      const s = Math.random() < 0.93 ? 1 : 2 + Math.random() * 2;
      g.fillRect(Math.random() * w, Math.random() * h, s, s);
    }
    // a few hairline cracks
    g.strokeStyle = 'rgba(70,66,60,0.25)';
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      let x = Math.random() * w, y = Math.random() * h;
      g.moveTo(x, y);
      for (let k = 0; k < 8; k++) { x += (Math.random() - 0.5) * 40; y += (Math.random() - 0.5) * 40; g.lineTo(x, y); }
      g.stroke();
    }
  });
}

/* ---------------- geometry helpers ---------------- */
// box-projected UVs (faces are unwelded so each vertex carries its face normal)
function boxUV(pos, nor, scale) {
  const uv = new Float32Array((pos.length / 3) * 2);
  for (let i = 0, j = 0; i < pos.length; i += 3, j += 2) {
    const ax = Math.abs(nor[i]), ay = Math.abs(nor[i + 1]), az = Math.abs(nor[i + 2]);
    let u, v;
    if (ax >= ay && ax >= az) { u = pos[i + 2]; v = pos[i + 1]; }
    else if (ay >= az) { u = pos[i]; v = pos[i + 2]; }
    else { u = pos[i]; v = pos[i + 1]; }
    uv[j] = u * scale; uv[j + 1] = v * scale;
  }
  return uv;
}

export function createHero(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setClearColor(BG, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  // true isometric, seen from the front-right like the cover
  camera.position.set(10, 10, 10);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.HemisphereLight('#ffffff', '#4a4440', 1.35));
  const key = new THREE.DirectionalLight('#fff6ea', 2.3);
  key.position.set(-4, 12, 7);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(light ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 });
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  const fill = new THREE.DirectionalLight('#dfe6ff', 0.55);
  fill.position.set(9, 3, -2);
  scene.add(fill);
  const rim = new THREE.DirectionalLight('#ff5a3a', 0.5);
  rim.position.set(-8, 1, -6);
  scene.add(rim);

  const world = new THREE.Group();   // pointer / drag rotation
  const rig = new THREE.Group();     // slow spin + scroll spin
  world.add(rig);
  scene.add(world);

  const concrete = concreteTexture();
  concrete.wrapS = concrete.wrapT = THREE.RepeatWrapping;
  const mat = new THREE.MeshStandardMaterial({ map: concrete, color: '#eeebe4', roughness: 0.93, metalness: 0 });

  // ---- red plinth: thick slab + L-shaped extension toward the front-left (as on the cover) ----
  const red = new THREE.MeshStandardMaterial({ color: '#c3141a', roughness: 0.72 });
  const plinth = new THREE.Group();
  const T = TARGET;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(T * 1.06, T * 0.14, T * 1.06), red);
  slab.position.y = -T * 0.5 - T * 0.07 - 0.01;
  const ext = new THREE.Mesh(new THREE.BoxGeometry(T * 0.5, T * 0.14, T * 0.62), red);
  ext.position.set(-T * 0.53 - T * 0.25 + 0.001, slab.position.y, T * 0.22);
  const step = new THREE.Mesh(new THREE.BoxGeometry(T * 0.5, T * 0.07, T * 0.3), red);
  step.position.set(ext.position.x, slab.position.y - T * 0.035, T * 0.53 + 0.15);
  [slab, ext, step].forEach((m) => { m.castShadow = m.receiveShadow = true; plinth.add(m); });
  const SLAB_TOP = slab.position.y + T * 0.07;   // top face, in plinth space
  rig.add(plinth);

  // ---- technical overlays ----
  const frame = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(T * 1.5, T * 1.5, T * 1.5)),
    new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.1 })
  );
  rig.add(frame);
  const scan = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(T * 1.3, 0.001, T * 1.3)),
    new THREE.LineBasicMaterial({ color: '#ff2a2a', transparent: true, opacity: 0.8 })
  );
  rig.add(scan);

  const dustGeo = new THREE.BufferGeometry();
  const dustN = 500;
  const dp = new Float32Array(dustN * 3);
  for (let i = 0; i < dustN; i++) {
    const r = 4 + Math.random() * 9, t = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1;
    dp[i * 3] = r * Math.sqrt(1 - u * u) * Math.cos(t);
    dp[i * 3 + 1] = r * u;
    dp[i * 3 + 2] = r * Math.sqrt(1 - u * u) * Math.sin(t);
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: '#cfcac0', size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0.4 }));
  scene.add(dust);

  /* ---------------- modules from the Rhino export ---------------- */
  const modules = [];
  const meshes = [];
  let ready = false;
  // the disassembled pieces double as the project menu: picking, focus and screen anchors
  const menu = { on: 0, onT: 0, turn: 0, slots: null, colors: [], forced: -1, onFrame: null, onSelect: null, shown: false };
  // turned so the circular face (four coves meeting) faces right, as on the cover
  const model = new THREE.Group();
  model.rotation.y = Math.PI / 2;
  rig.add(model);

  // a sticker lying on one face of a piece
  const pictures = new Map();   // each picture is loaded once and shared by the pieces' own materials
  function sticker([, name, face, x, y, z, size, tilt]) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1));
    if (!pictures.has(name)) {
      pictures.set(name, new Promise((done, fail) => {
        new THREE.TextureLoader().load(`assets/stickers/${name}.webp`, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          done(tex);
        }, undefined, fail);
      }));
    }
    // a little light of their own, so the colours hold on the shaded faces under the halftone
    const sm = new THREE.MeshStandardMaterial({ color: '#b8b8b8', transparent: true, alphaTest: 0.05, roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.55, polygonOffset: true, polygonOffsetFactor: -4 });
    // alpha is left as a mark for the halftone pass, which prints stickers with a lighter screen
    Object.assign(sm, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ConstantAlphaFactor, blendAlpha: STICKER_MARK });
    plane.material = sm;
    // the same number in the glow's mask
    const aura = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.05, polygonOffset: true, polygonOffsetFactor: -4 });
    plane.layers.enable(1);
    plane.visible = false;
    pictures.get(name).then((tex) => {
      sm.map = sm.emissiveMap = aura.map = tex;
      aura.needsUpdate = true;
      sm.needsUpdate = true;
      const { width, height } = tex.image;
      plane.scale.set(width, height, 1).multiplyScalar(size * TARGET / Math.max(width, height));
      plane.visible = true;
    }).catch(() => console.warn(`sticker ${name} failed to load`));
    // sides stand upright; flat faces read from the front of the menu
    const n = new THREE.Vector3();
    n[face[0]] = face[1] === '+' ? 1 : -1;
    const up = (face[0] === 'y' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).applyAxisAngle(n, tilt);
    plane.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(up.clone().cross(n), up, n));
    plane.position.set(x, y, z).multiplyScalar(TARGET).addScaledVector(n, 0.004);
    plane.receiveShadow = true;
    return { mesh: plane, normal: n, aura };
  }

  fetch('assets/cube.json').then((r) => r.json()).then((data) => {
    const s = TARGET / Math.max(...data.size);
    // centre the designed stack so modules separate both up and down
    const meanLift = data.modules.reduce((a, m) => a + m.explodeY, 0) / data.modules.length;
    data.modules.forEach((m) => {
      const pos = new Float32Array(m.pos.length);
      const c = m.center;
      for (let i = 0; i < m.pos.length; i += 3) {
        pos[i] = (m.pos[i] - c[0]) * s;
        pos[i + 1] = (m.pos[i + 1] - c[1]) * s;
        pos[i + 2] = (m.pos[i + 2] - c[2]) * s;
      }
      const nor = new Float32Array(m.nor);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(boxUV(pos, nor, 0.42), 2));
      geo.setIndex(m.idx);
      geo.computeBoundingSphere();
      geo.computeBoundingBox();

      // own material per module, so the menu can dim the pieces that are not picked
      const mesh = new THREE.Mesh(geo, mat.clone());
      mesh.castShadow = mesh.receiveShadow = true;
      const home = new THREE.Vector3(c[0] * s, c[1] * s, c[2] * s);
      mesh.position.copy(home);
      model.add(mesh);

      // the number of the project this piece opens (see stickers.js)
      const plate = sticker(STICKERS.find((d) => d[0] === m.order));
      mesh.add(plate.mesh);

      const radial = home.clone().setY(0);
      if (radial.lengthSq() < 1e-6) radial.set(1, 0, 0);
      radial.normalize();
      const mod = {
        mesh, home,
        order: m.order,
        lift: (m.explodeY - meanLift) * s * STACK_GAIN,
        radial,
        axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
        spin: (Math.random() - 0.5) * 1.2,
        hover: 0, hoverT: 0,
        rest: new THREE.Matrix4().setPosition(home),   // where it would be without the hover, for picking and the labels
        flip: 0, flipped: 0,
        face: Math.atan2(plate.normal.x, plate.normal.z), yaw: 0,   // where its number points, and its turn to show it
        apart: 0, seated: true,   // how far out of the cube it is, for the stone sounds
        dim: 0,
        plate: plate.mesh, aura: plate.aura,   // its number, and that number in the glow's mask
        tint: [mesh.material, ...mesh.children.map((d) => d.material)].flatMap((m) => [m.color, m.emissive]).map((c) => ({ c, base: c.clone() })),
        introAxis: new THREE.Vector3(Math.random() - 0.5, 1, Math.random() - 0.5).normalize(),
      };
      mesh.userData.mod = mod;
      mesh.layers.enable(1);   // what the glow's mask sees
      modules.push(mod);
      meshes.push(mesh);
    });
    // menu slots run down the exploded stack, top piece first; a piece keeps its slot, as its number
    // is the project that slot opens
    menu.slots = modules.slice().sort((a, b) => b.lift - a.lift);
    // the zigzag is always the same, top piece (Mission statement) on the left, so the numbers read left to right and down, however the cube is turned as it opens
    menu.slots.forEach((mod, i) => { mod.slot = i; mod.side = i % 2 ? 1 : -1; });
    ready = true;
    colorPieces();
  }).catch((err) => console.warn('cube.json failed to load', err));

  // each piece in the color of its project's category; one without a category stays plain concrete
  function colorPieces() {
    if (!menu.slots) return;
    menu.slots.forEach((mod, i) => {
      if (menu.colors[i]) mod.tint[0].base.set(menu.colors[i]).multiplyScalar(COLOR_GAIN);
    });
  }

  /* ---------------- halftone post-process ---------------- */
  const rt = new THREE.WebGLRenderTarget(2, 2, { samples: light ? 2 : 4, type: THREE.HalfFloatType });
  // the glow round the picked piece's number: the number alone, small, blurred sideways and then upright
  const glowA = new THREE.WebGLRenderTarget(2, 2), glowB = new THREE.WebGLRenderTarget(2, 2);
  const unlit = new THREE.MeshBasicMaterial({ color: '#000000' });   // the pieces in the mask: they only hide what is behind them
  const blur = new THREE.ShaderMaterial({
    uniforms: { tMask: { value: null }, uStep: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D tMask; uniform vec2 uStep; varying vec2 vUv;
      void main() {
        float sum = 0.0, all = 0.0;
        for (int i = -10; i <= 10; i++) {
          float w = exp(-float(i * i) / 40.0);
          sum += texture2D(tMask, vUv + uStep * float(i)).r * w; all += w;
        }
        gl_FragColor = vec4(sum / all, 0.0, 0.0, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
  const post = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: rt.texture },
      tGlow: { value: glowA.texture },
      uGlow: { value: 0 },
      uDot: { value: 4.0 },
      uTime: { value: 0 },
      uFade: { value: 1 },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse; uniform sampler2D tGlow; uniform float uGlow; uniform float uDot; uniform float uTime; uniform float uFade;
      varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      void main() {
        vec4 c = texture2D(tDiffuse, vUv);
        c.rgb = pow(max(c.rgb, 0.0), vec3(1.0 / 2.2));
        vec2 p = gl_FragCoord.xy;
        float a = c.a;
        float mark = 1.0 - smoothstep(0.01, 0.03, abs(a - ${STICKER_MARK}));
        a = mix(a, 1.0, mark);
        // carbon-fibre weave background, as on the cover
        vec2 cell = floor(p / 4.0);
        vec2 f = fract(p / 4.0);
        float dir = mod(cell.x + cell.y, 2.0);
        float stripe = dir > 0.5 ? f.x : f.y;
        float weave = 0.5 + 0.5 * sin(stripe * 3.14159);
        vec3 bg = vec3(0.045) + weave * 0.03;
        // halftone dot screen on geometry (45deg), dot radius from darkness
        float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
        float s = 0.70710678;
        vec2 q = mat2(s, -s, s, s) * p / uDot;
        vec2 g = fract(q) - 0.5;
        float r = sqrt(clamp(1.0 - lum, 0.0, 1.0)) * 0.64 + 0.08;
        float dotm = smoothstep(r + 0.07, r - 0.07, length(g));
        vec3 ink = mix(c.rgb * 1.06, c.rgb * 0.42, dotm * mix(0.85, 0.3, mark));
        vec3 col = mix(bg, ink, a);
        if (uGlow > 0.0) {
          float g = texture2D(tGlow, vUv).r;
          col += vec3(0.95, 0.07, 0.09) * smoothstep(0.0, 0.3, g) * 1.1;
        }
        col += (hash(p + uTime) - 0.5) * 0.04;
        vec2 uv = vUv - 0.5;
        col *= 1.0 - dot(uv, uv) * 0.5;
        gl_FragColor = vec4(col * uFade, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
  const quadScene = new THREE.Scene();
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post);
  quadScene.add(quad);
  function drawGlow() {
    const glow = modules.reduce((most, mod) => Math.max(most, mod.glow), 0);
    post.uniforms.uGlow.value = glow > 0.005 ? glow : 0;
    if (!post.uniforms.uGlow.value) return;
    modules.forEach((mod) => { mod.aura.color.setScalar(mod.glow); mod.solid = mod.mesh.material; mod.ink = mod.plate.material; mod.mesh.material = unlit; mod.plate.material = mod.aura; });
    camera.layers.set(1);
    renderer.shadowMap.autoUpdate = false;
    renderer.setClearColor('#000000', 1);
    renderer.setRenderTarget(glowA);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.shadowMap.autoUpdate = true;
    camera.layers.set(0);
    modules.forEach((mod) => { mod.mesh.material = mod.solid; mod.plate.material = mod.ink; });
    quad.material = blur;
    [[glowA, glowB, 1 / glowA.width, 0], [glowB, glowA, 0, 1 / glowA.height]].forEach(([from, to, x, y]) => {
      blur.uniforms.tMask.value = from.texture;
      blur.uniforms.uStep.value.set(x, y);
      renderer.setRenderTarget(to);
      renderer.render(quadScene, quadCam);
    });
    quad.material = post;
  }

  /* ---------------- state + input ---------------- */
  let stone = null;   // { slide(speed), knock(order, landing, delay) }: the sound of the pieces moving
  const heard = { burst: 0, dragY: 0, open: false };   // the motion already turned into sound
  const state = {
    explode: 0, explodeT: 0,
    shift: 0, shiftT: 0, fh: 11,   // vertical follow of the visible window (+1 = up half a screen)
    burst: 0,
    rotX: 0, rotY: 0, rotXT: 0, rotYT: 0,
    spinV: 0, dragY: 0,
    hovered: null,
    running: true,
    fade: 1,
  };
  const pointer = new THREE.Vector2(-9, -9);
  const ray = new THREE.Raycaster();
  let W = 1, H = 1;

  let asleep = false;
  function resize() {
    if (asleep) return;
    // on a phone the browser's bars come and go while scrolling: the canvas keeps the size it has without them
    const w = light ? canvas.clientWidth : window.innerWidth, h = light ? canvas.clientHeight : window.innerHeight;
    if (light && w === W && h === H && canvas.width > 1) return;
    W = w; H = h;
    const dpr = Math.min(window.devicePixelRatio || 1, light ? 1.5 : 1.75);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    rt.setSize(Math.floor(W * dpr), Math.floor(H * dpr));
    // sized by the page, not the screen's pixels, so the glow is equally wide on every display
    [glowA, glowB].forEach((g) => g.setSize(Math.ceil(W / 3), Math.ceil(H / 3)));
    post.uniforms.uDot.value = 3.4 * dpr;
    const aspect = W / H;
    const mobile = aspect < 0.9;
    const fh = mobile ? 13 / Math.max(aspect, 0.45) * 0.6 : 11;
    const shiftX = mobile ? 0 : (aspect > 1.4 ? 0.12 : 0.07);
    const shiftY = mobile ? 0.12 : 0.02;
    const fw = fh * aspect;
    state.fh = fh;
    camera.left = -fw / 2 - fw * shiftX;
    camera.right = fw / 2 - fw * shiftX;
    camera.top = fh / 2 - fh * shiftY;
    camera.bottom = -fh / 2 - fh * shiftY;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  let dragging = false, downY = 0, lastX = 0, moved = 0;
  const inHero = () => window.scrollY < H * 0.85;
  const menuLive = () => menu.on > 0.5 && !!menu.slots;
  const setPointer = (e) => {
    pointer.x = (e.clientX / W) * 2 - 1;
    pointer.y = -(e.clientY / H) * 2 + 1;
  };
  // a picked piece slides out from under the pointer, so pieces are picked where they rest; the one
  // already picked also holds where it has slid to. Otherwise it flickers in and out at its edges
  const pick = () => {
    ray.setFromCamera(pointer, camera);
    const held = state.hovered;
    const slid = held && ray.intersectObject(held.mesh, false)[0];
    modules.forEach((mod) => mod.mesh.matrixWorld.multiplyMatrices(model.matrixWorld, mod.rest));   // the next frame puts the real place back
    const hit = ray.intersectObjects(meshes, false)[0];
    if (slid && !(hit && hit.distance < slid.distance)) return held;
    return hit ? hit.object.userData.mod : null;
  };
  window.addEventListener('pointermove', (e) => {
    setPointer(e);
    state.rotYT = pointer.x * 0.32;
    state.rotXT = -pointer.y * 0.12;
    // nothing is picked through the note about the cube or an opened picture
    if (e.target.closest && e.target.closest('.cube-note, .lb')) pointer.set(-9, -9);
    if (dragging) {
      const dx = e.clientX - lastX;
      state.spinV = dx * 0.006;
      state.dragY += dx * 0.006;
      moved += Math.abs(dx) + Math.abs(e.clientY - downY) * 0.1;
      lastX = e.clientX;
    }
  }, { passive: true });
  window.addEventListener('pointerdown', (e) => {
    if (!(inHero() || menuLive()) || e.button !== 0 || e.target.closest('a, button, .hud, .cube-note, .lb')) return;
    dragging = true; moved = 0; lastX = e.clientX; downY = e.clientY;
  });
  window.addEventListener('pointerup', (e) => {
    if (dragging && moved < 6) {
      if (menuLive()) {
        // touch has no hover to rely on: pick under the finger
        setPointer(e);
        const mod = ready && pick();
        if (mod && menu.onSelect) menu.onSelect(mod.slot);
      } else if (inHero()) {
        if (state.hovered) flip(state.hovered);
        else if (Math.abs(pointer.x) < 0.9) burst();
      }
    }
    dragging = false;
  });

  function burst() {
    if (!window.gsap) return;
    window.gsap.killTweensOf(state, 'burst');
    window.gsap.timeline()
      .to(state, { burst: 1, duration: 0.35, ease: 'power3.out' })
      .to(state, { burst: 0, duration: 1.6, ease: 'elastic.out(1, 0.45)' });
  }
  // a clicked module pops out of the assembly, spins a full turn about its outward axis and slots back in
  function flip(mod) {
    if (!window.gsap || mod.flipping) return;
    mod.flipping = true;
    window.gsap.timeline({ onComplete: () => { mod.flipping = false; mod.flip = 0; } })
      .to(mod, { flip: 1, duration: 1.3, ease: 'power3.inOut' });
  }

  /* ---------------- loop ---------------- */
  const clock = new THREE.Clock();
  const intro = { v: 0 };
  const q = new THREE.Quaternion();
  const qa = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const _v = new THREE.Vector3();
  const _p = new THREE.Vector3();
  const _qi = new THREE.Quaternion();
  // screen right / up of the iso camera, in scene space
  camera.updateMatrixWorld();
  const CAM_R = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const CAM_U = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);

  // a menu place, fixed on screen: even rows down the view, alternating left and right of the
  // stack's axis (mod.side), carried back into model space through the world, rig and model turns
  function menuPlace({ slot, side }) {
    const n = menu.slots.length;
    const span = camera.top - camera.bottom;
    const top = camera.top - span * MENU_BAND[0], bottom = camera.bottom + span * MENU_BAND[1];
    const y = top - (slot + 0.5) / n * (top - bottom);
    const x = side * Math.min(span * MENU_COL, (camera.right - camera.left) * 0.16);
    _qi.copy(world.quaternion).invert();
    return _p.copy(CAM_R).multiplyScalar(x).addScaledVector(CAM_U, y)
      .applyQuaternion(_qi).divideScalar(rig.scale.x)
      .applyAxisAngle(UP, -(rig.rotation.y + model.rotation.y));
  }

  function tick() {
    requestAnimationFrame(tick);
    if (!state.running || W < 2 || H < 2) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    state.explode += (state.explodeT - state.explode) * Math.min(1, dt * 6);
    state.rotX += (state.rotXT - state.rotX) * Math.min(1, dt * 3);
    state.rotY += (state.rotYT - state.rotY) * Math.min(1, dt * 3);
    if (!dragging) { state.dragY += state.spinV; state.spinV *= 0.94; }

    world.rotation.x = state.rotX;
    world.rotation.y = state.rotY + state.dragY + Math.sin(t * 0.25) * 0.05;
    rig.rotation.y = state.explode * 0.9 + t * 0.035;
    // follow the centre of the hero's still-visible window as the next section slides over it
    // (rig y is world-up; the iso camera sees it foreshortened by cos(35.26°))
    state.shift += (state.shiftT - state.shift) * Math.min(1, dt * 6);
    rig.position.y = Math.sin(t * 0.8) * 0.05 + state.shift * state.fh * 0.5 / 0.8165;
    // the exploded stack is taller than the cube; shrink so it fits the uncovered slice
    rig.scale.setScalar(1 - state.explode * 0.2 - menu.on * 0.04);

    // hover: pick the module under the pointer (or the one whose menu label is pointed at)
    menu.on += (menu.onT - menu.on) * Math.min(1, dt * 6);
    // the pieces turn to the viewer more slowly than they travel, so a quick scroll doesn't whip them round
    menu.turn += (menu.on - menu.turn) * Math.min(1, dt * 3);
    const facing = menu.turn * menu.turn * (3 - 2 * menu.turn);
    const live = menuLive();
    let hovered = null;
    if (ready && live) hovered = menu.forced >= 0 ? menu.slots[menu.forced] : pick();
    else if (ready && state.explode < 0.25 && inHero() && intro.v > 0.98) hovered = pick();
    state.hovered = hovered;
    document.body.classList.toggle('cube-hover', !!hovered && !live);
    document.body.classList.toggle('cube-menu-hover', !!hovered && live);

    const e = state.explode;
    let slid = 0;
    // the cube also grinds, more quietly, as it bursts open and as it is turned by hand
    let grind = Math.abs(state.burst - heard.burst) * 0.1 + Math.min(0.35 * dt, Math.abs(state.dragY - heard.dragY) * 0.12) * (1 - e);
    heard.dragY = state.dragY;
    heard.burst = state.burst;
    if (stone && (heard.open ? state.burst < 0.05 : state.burst > 0.1)) {
      heard.open = !heard.open;
      [6, 3, 1].forEach((order, i) => stone.knock(order, !heard.open, i * 0.07));
    }
    for (const mod of modules) {
      mod.hoverT = mod === hovered ? 1 : 0;
      mod.hover += (mod.hoverT - mod.hover) * Math.min(1, dt * 8);
      // in the menu the other pieces sink back into the halftone while one is picked
      const dimT = live && hovered && mod !== hovered ? 1 : 0;
      mod.dim += (dimT - mod.dim) * Math.min(1, dt * 6);
      for (const { c, base } of mod.tint) c.copy(base).multiplyScalar(1 - mod.dim * 0.5);
      // the picked piece's number turns red and lights up; the piece keeps its color
      mod.glow = mod.hover * menu.on;
      mod.plate.material.color.lerp(GLOW, mod.glow);
      mod.plate.material.emissive.lerp(GLOW, mod.glow);

      // intro: modules descend into place in their assembly order
      const ip = Math.min(1, Math.max(0, (intro.v - mod.order * 0.075) / 0.45));
      const ie = 1 - Math.pow(1 - ip, 3);
      const pre = 1 - ie;

      // scroll: designed vertical stack, top of the stack leaves first
      const ep = Math.min(1, Math.max(0, (e - (7 - mod.order) * 0.045) / 0.68));
      const ee = ep * ep * (3 - 2 * ep);
      slid += Math.abs(ep - mod.apart);
      mod.apart = ep;
      if (mod.seated ? ep > 0.03 : ep < 0.005) {
        mod.seated = !mod.seated;
        if (stone) stone.knock(mod.order, mod.seated);
      }
      // a clicked piece breaks loose, grinds round and drops back in
      grind += Math.max(0, mod.flip - mod.flipped) * 0.16;
      if (stone && mod.flipped === 0 && mod.flip > 0) stone.knock(mod.order, false);
      if (stone && mod.flipped < 0.97 && mod.flip >= 0.97) stone.knock(mod.order, true);
      mod.flipped = mod.flip;

      const out = mod.home.clone().normalize();
      mod.mesh.position.copy(mod.home)
        .addScaledVector(UP, mod.lift * ee + pre * (4 + mod.order * 0.9))
        .addScaledVector(mod.radial, SPREAD * ee + state.burst * 0.9);
      // in the menu every piece glides to its own place in an evenly spaced zigzag
      const mo = menu.on * ee;
      if (mo > 0 && menu.slots) mod.mesh.position.lerp(menuPlace(mod), mo);
      mod.mesh.position.addScaledVector(out, state.burst * 0.35 + Math.sin(mod.flip * Math.PI) * 0.9);
      mod.rest.setPosition(mod.mesh.position);
      mod.mesh.position
        .addScaledVector(mod.radial, mod.hover * menu.on * 0.25)
        .addScaledVector(out, mod.hover * 0.22);
      mod.mesh.scale.setScalar(1 + mod.hover * menu.on * 0.08);

      const ang = mod.spin * ee * (1 - mo * 0.6) + state.burst * mod.spin * 0.4;
      qa.setFromAxisAngle(mod.axis, ang);
      q.setFromAxisAngle(mod.introAxis, pre * 2.2);
      q.multiply(qa);
      if (mod.flip > 0) { qa.setFromAxisAngle(out, mod.flip * Math.PI * 0.5 * 4); q.multiply(qa); }
      // in the menu every piece turns its number to the viewer, and sways a little so it stays alive
      const front = Math.PI / 4 + mod.side * MENU_TURN + Math.sin(t * 0.5 + mod.slot * 1.7) * 0.1;
      const turn = front - mod.face - rig.rotation.y - model.rotation.y - world.rotation.y;
      // the short way round when it sets off, either way, and no change of mind while it is turning
      const near = facing > 0.001 && facing < 0.999 ? mod.yaw : 0;
      mod.yaw = near + Math.atan2(Math.sin(turn - near), Math.cos(turn - near));
      if (facing > 0) q.premultiply(qa.setFromAxisAngle(UP, mod.yaw * facing * ee));
      mod.mesh.quaternion.copy(q);
      _v.setFromMatrixPosition(mod.rest);
      mod.rest.makeRotationFromQuaternion(q).setPosition(_v);
    }

    if (stone && dt > 0 && modules.length) stone.slide((slid / modules.length + grind) / dt);

    // the plinth drops as the stack opens, and further if a low piece would cut into the slab:
    // keep the slab top under the lowest corner of every module (model only turns about Y)
    let lowest = Infinity;
    if (ready) {
      for (const mod of modules) {
        mod.mesh.updateMatrix();
        const bb = mod.mesh.geometry.boundingBox;
        for (let c = 0; c < 8; c++) {
          _v.set(c & 1 ? bb.max.x : bb.min.x, c & 2 ? bb.max.y : bb.min.y, c & 4 ? bb.max.z : bb.min.z).applyMatrix4(mod.mesh.matrix);
          lowest = Math.min(lowest, _v.y);
        }
      }
    }
    const drop = -e * 2.2 - (1 - Math.min(1, intro.v * 2)) * 2;
    const clear = lowest - SLAB_TOP - 0.08;
    plinth.position.y = drop + Math.min(0, clear - drop) * Math.min(1, e / 0.15);
    plinth.rotation.y = e * 0.5;
    frame.scale.setScalar(1 + e * 0.8);
    frame.rotation.y = -t * 0.05;
    frame.material.opacity = 0.1 * (1 - e * 0.6);
    scan.position.y = Math.sin(t * 0.9) * TARGET * 0.62;
    scan.material.opacity = 0.8 * (1 - e) * intro.v;
    dust.rotation.y = t * 0.02;

    // where each piece sits on screen (x, y at rest, for the menu labels, which would otherwise slip from
    // under the pointer too; px, py as it is now, for the ends of their leaders)
    if (menu.onFrame && menu.slots && (menu.on > 0.005 || menu.shown)) {
      scene.updateMatrixWorld();
      menu.shown = menu.on > 0.005;
      const anchors = menu.slots.map((mod) => {
        mod.mesh.getWorldPosition(_v).project(camera);
        const px = (_v.x + 1) / 2 * W, py = (1 - _v.y) / 2 * H;
        _v.setFromMatrixPosition(mod.rest).applyMatrix4(model.matrixWorld).project(camera);
        return { x: (_v.x + 1) / 2 * W, y: (1 - _v.y) / 2 * H, px, py };
      });
      menu.onFrame(anchors, menu.on, live && hovered ? hovered.slot : -1);
    }

    post.uniforms.uTime.value = t;
    post.uniforms.uFade.value = state.fade;

    renderer.setRenderTarget(rt);
    renderer.setClearColor(BG, 0);
    renderer.clear();
    renderer.render(scene, camera);
    drawGlow();
    renderer.setRenderTarget(null);
    renderer.render(quadScene, quadCam);
  }
  tick();

  return {
    intro,
    setExplode(v) { state.explodeT = v; },
    setShift(v) { state.shiftT = v; },
    setFade(v) { state.fade = v; },
    setRunning(v) {
      if (v && !state.running) clock.getDelta();
      // out of sight on a phone, it gives its share of the graphics memory back
      if (light && ready && v === asleep) {
        asleep = !v;
        if (v) resize(); else { release(renderer, scene); [rt, glowA, glowB].forEach((t) => t.dispose()); }
      }
      state.running = v;
      // a stopped loop can't fade the menu out, so drop it at once
      if (!v && menu.shown && menu.onFrame) { menu.on = menu.turn = 0; menu.shown = false; menu.onFrame([], 0, -1); }
      if (!v) document.body.classList.remove('cube-hover', 'cube-menu-hover');
      if (!v && stone) stone.slide(0);
    },
    burst,
    setStone(s) { stone = s; },
    // menu: { colors: [one per slot, '' for concrete], onFrame(anchors, on, hovered), onSelect(slot) }
    setMenu(opts) { Object.assign(menu, opts); colorPieces(); },
    setMenuOn(v) { menu.onT = v; },
    focusMenu(slot) { menu.forced = slot; },
  };
}
