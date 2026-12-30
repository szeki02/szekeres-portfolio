// Phones and tablets get a lighter page: Safari on an iPhone reloads a page that takes too much memory. They load
// smaller pictures and shorter-lived sounds, and what a 3D scene holds on the graphics chip is let go while it is off
// screen. Computers are not affected by anything that asks for `light`.
import { SMALL } from './small-images.js';

export const light = window.matchMedia('(hover: none) and (pointer: coarse)').matches;

// the phone's copy of a picture, where there is one (tools/small_images.py makes them)
export const small = (src) => {
  // a ?v= number after a file name makes browsers fetch a replaced picture again; the small copy carries it too
  const name = light && /^assets\/img\/([^/]+)\.\w+(\?v=\d+)?$/.exec(src || '');
  return name && SMALL.has(name[1]) ? `assets/small/${name[1]}.webp${name[2] || ''}` : src;
};

// the thumbnails in the menu are a few centimetres wide on a phone, so they have copies of their own
export const thumb = (src) => (light ? src.replace(/^assets\/img\/([^/]+)\.\w+$/, 'assets/small/thumb-$1.webp') : src);

// swaps the page's pictures for the small copies before they load; the full-screen viewer still opens the original
export function lightenImages(root = document) {
  if (!light) return;
  root.querySelectorAll('img[src]').forEach((img) => {
    const src = img.getAttribute('src'), to = small(src);
    if (to === src) return;
    if (!img.dataset.full) img.dataset.full = src;
    const set = img.getAttribute('srcset');
    img.addEventListener('error', () => { if (set) img.srcset = set; img.src = src; }, { once: true });
    img.removeAttribute('srcset');
    img.src = to;
  });
}

// lets go of everything a scene holds on the graphics chip. The scene itself stays, so the next time it is drawn
// three.js puts it all back; `textures` are the ones only the shaders know about
export function release(renderer, scene, textures = []) {
  const all = new Set(textures.filter(Boolean));
  scene.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.isInstancedMesh) o.dispose();
    if (o.isLight && o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
    [o.material, o.customDepthMaterial].flat().forEach((m) => m && Object.values(m).forEach((v) => { if (v && v.isTexture) all.add(v); }));
  });
  all.forEach((t) => t.dispose());
  renderer.setPixelRatio(1);
  renderer.setSize(1, 1, false);
}

// geometry ships as plain bytes; where a host won't serve those, `backup` reads the same bytes from a .json
export const bytes = (url, backup) => fetch(url).then((r) => { if (!r.ok) throw new Error(`${url} ${r.status}`); return r.arrayBuffer(); }).catch(() => backup());
export function fromBase64(text) {
  const s = atob(text), u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return u8.buffer;
}
