// Zooming and moving about in the two animated diagrams (Design Studio V development cycle, Design Studio IV life
// cycle). The scene keeps its own camera; this only picks the part of its picture that fills the window, so lines
// and textures are drawn sharp at every zoom.
import { t, translate } from './i18n.js';

const MAX = 6;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// z: zoom, x and y: centre of the window in the whole picture (0 is its middle, ±0.5 its edges)
export function createView() {
  const now = { z: 1, x: 0, y: 0 }, to = { z: 1, x: 0, y: 0 };
  let own = false;   // true once the visitor has chosen a view, until it is reset
  let home = { z: 1, x: 0, y: 0 };
  const fit = () => {
    to.z = clamp(to.z, 1, MAX);
    const room = 0.5 - 0.5 / to.z;
    to.x = clamp(to.x, -room, room); to.y = clamp(to.y, -room, room);
  };
  return {
    get own() { return own; },
    get zoom() { return to.z / home.z; },
    // px, py: the point that stays under the finger, measured like x and y but in the window
    zoomAt(f, px = 0, py = 0, direct = false) {
      const z = clamp(to.z * f, 1, MAX);
      to.x += px / to.z - px / z; to.y += py / to.z - py / z; to.z = z;
      own = true; fit();
      if (direct) Object.assign(now, to);
    },
    move(dx, dy) { to.x -= dx / to.z; to.y -= dy / to.z; own = true; fit(); Object.assign(now, to); },
    reset() { own = false; },
    jumpHome() { own = false; Object.assign(to, home); Object.assign(now, home); },
    apply(camera, w, h, dt, at) {
      home = at;
      if (!own) Object.assign(to, home);
      const k = Math.min(1, dt * 9);
      for (const a of ['z', 'x', 'y']) { now[a] += (to[a] - now[a]) * k; if (Math.abs(to[a] - now[a]) < 1e-4) now[a] = to[a]; }
      if (now.z === 1 && !now.x && !now.y) { if (camera.view && camera.view.enabled) camera.clearViewOffset(); return; }
      camera.setViewOffset(w, h, (now.x + 0.5 - 0.5 / now.z) * w, (now.y + 0.5 - 0.5 / now.z) * h, w / now.z, h / now.z);
    },
  };
}

// One finger sideways turns the model and up or down still scrolls the page, zoomed in or not, so nobody gets stuck
// in the diagram. Two fingers zoom and move, a double tap zooms in and back out, and there are buttons for all of it.
export function touchView(el, scene) {
  const { view } = scene;
  const ui = document.createElement('div');
  ui.className = 'lc-zoom';
  ui.innerHTML = '<button type="button" data-z="in" aria-label="Zoom in">+</button><button type="button" data-z="out" aria-label="Zoom out">−</button><button type="button" data-z="reset" aria-label="Reset the view" disabled>↺</button>';
  translate(ui);
  const hint = document.createElement('p');
  hint.className = 'lc-hint px';
  hint.textContent = t('SWIPE TO TURN, PINCH TO ZOOM');
  hint.setAttribute('aria-hidden', 'true');
  el.append(ui, hint);
  const reset = ui.querySelector('[data-z="reset"]');

  let told = 0, turned = false;   // the second hint comes with the first zoom
  const say = () => {
    reset.disabled = !view.own && !turned;
    el.classList.toggle('is-zoomed', view.own);
    if (view.own && told < 2) {
      told = 2;
      hint.textContent = t('MOVE WITH TWO FINGERS');
      hint.classList.remove('is-off');
      setTimeout(() => hint.classList.add('is-off'), 3500);
    } else if (!told && turned) { told = 1; hint.classList.add('is-off'); }
  };
  const home = () => { view.reset(); scene.straighten(); turned = false; say(); };
  ui.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.z === 'reset') home(); else { view.zoomAt(b.dataset.z === 'in' ? 1.6 : 1 / 1.6); say(); }
  });

  let mode = '', x = 0, y = 0, gap = 0, box = null, tapAt = 0, tapX = 0, tapY = 0, t0 = 0;
  const spot = (px, py) => [(px - box.left) / box.width - 0.5, (py - box.top) / box.height - 0.5];
  const pair = (t) => [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2, Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)];
  el.addEventListener('touchstart', (e) => {
    if (e.target.closest('.lc-zoom')) { mode = ''; return; }
    const t = e.targetTouches;
    box = el.getBoundingClientRect();
    if (t.length === 2) { if (e.cancelable) e.preventDefault(); mode = 'two'; [x, y, gap] = pair(t); }
    else if (t.length === 1) { mode = 'wait'; x = t[0].clientX; y = t[0].clientY; t0 = e.timeStamp; }
    else mode = '';
  }, { passive: false });
  el.addEventListener('touchmove', (e) => {
    const t = e.targetTouches;
    if (mode === 'two' && t.length === 2) {
      if (!e.cancelable) return;   // the page is already scrolling
      e.preventDefault();
      const [nx, ny, ng] = pair(t);
      view.move((nx - x) / box.width, (ny - y) / box.height);
      if (gap > 0 && ng > 0) view.zoomAt(ng / gap, ...spot(nx, ny), true);
      [x, y, gap] = [nx, ny, ng];
      say();
    } else if (mode === 'wait') {
      const dx = t[0].clientX - x, dy = t[0].clientY - y;
      if (Math.hypot(dx, dy) < 8) return;
      mode = Math.abs(dx) > Math.abs(dy) && e.cancelable ? 'turn' : 'page';
      x = t[0].clientX;
    }
    if (mode === 'turn') {
      if (e.cancelable) e.preventDefault();
      scene.turn(t[0].clientX - x); x = t[0].clientX;
      turned = true; say();
    }
  }, { passive: false });
  el.addEventListener('touchend', (e) => {
    if (mode === 'wait' && e.timeStamp - t0 < 260) {
      if (e.timeStamp - tapAt < 340 && Math.hypot(x - tapX, y - tapY) < 36) {
        if (e.cancelable) e.preventDefault();
        tapAt = 0;
        if (view.zoom > 1.15) { view.reset(); say(); } else { view.zoomAt(2.2, ...spot(x, y)); say(); }
      } else { tapAt = e.timeStamp; tapX = x; tapY = y; }
    }
    // the finger left behind by a pinch does nothing until it is lifted too
    mode = '';
  }, { passive: false });
  el.addEventListener('touchcancel', () => { mode = ''; });
  // Safari would zoom the whole page
  el.addEventListener('gesturestart', (e) => e.preventDefault());
  // the next visit starts from the whole picture again
  return { leave() { view.jumpHome(); scene.straighten(); turned = false; say(); } };
}
