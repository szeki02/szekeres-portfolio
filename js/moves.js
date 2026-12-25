// Sounds that follow an animated model: which pieces are heard, and when the timeline passes them.
// Used by the life cycle (Design Studio IV) and the development cycle (Design Studio V).

// groups: { name: [{ u, voice, ... }] }, the pieces that move together. Thousands of them would only make noise, so
// each group keeps at most `most(name)`, spread evenly over its duration. Returns them all in order of time
export function thin(groups, most) {
  const out = [];
  for (const [name, g] of Object.entries(groups)) {
    g.sort((a, b) => a.u - b.u);
    const n = Math.min(g.length, most(name));
    for (let k = 0; k < n; k++) out.push(g[Math.floor((k + 0.5) * g.length / n)]);
  }
  return out.sort((a, b) => a.u - b.u);
}

// The same, for pieces that carry a weight w (how much of the picture they are): each share of the group's weight is
// spoken for by its heaviest piece, so what is heard is what the eye is on
export function lead(groups, most) {
  const out = [];
  for (const [name, g] of Object.entries(groups)) {
    g.sort((a, b) => a.u - b.u);
    const share = g.reduce((sum, s) => sum + s.w, 0) / most(name);
    let sum = 0, best = null, slot = 0;
    for (const s of g) {
      const k = Math.floor(sum / share);
      if (best && k > slot) { out.push(best); best = null; }
      slot = k;
      if (!best || s.w > best.w) best = s;
      sum += s.w;
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => a.u - b.u);
}

// How much is moving at each moment of the timeline, added up piece by piece: a texture that follows it swells and
// stops with the picture. add: a piece of weight w moves from a to b, shape(0..1) = how fast; loud: the peak of each stage
export function motion(stages, loud) {
  const STEP = 80, sum = new Float32Array(stages * STEP);
  return {
    add(a, b, w, shape = () => 1) {
      for (let i = Math.max(0, Math.floor(a * STEP)); i < Math.min(sum.length, b * STEP); i++) {
        const p = ((i + 0.5) / STEP - a) / (b - a);
        if (p > 0 && p < 1) sum[i] += w * shape(p);
      }
    },
    finish() {
      for (let k = 0; k < stages; k++) {
        const part = sum.subarray(k * STEP, (k + 1) * STEP), top = Math.max(...part) || 1;
        for (let i = 0; i < STEP; i++) part[i] *= loud[k] / top;
      }
    },
    at: (u) => sum[Math.min(sum.length - 1, Math.max(0, Math.floor(u * STEP)))],
  };
}

// Call the result once per frame with the timeline before and after, and the seconds between. It plays the pieces
// passed on the way, forwards or back, and holds each bed while the timeline moves inside one of its spans.
// spans: [bed, from, to, level]; fastest: stages a second beyond which a jump across the section stays quiet;
// gain: how strong this model's sounds are, 1 = as set in sound.js; speed: the timeline's own, if from and to run ahead of it
export function follow(sound, spans, fastest, gain = 1) {
  const beds = [...new Set(spans.map((s) => s[0]))];
  return (sounds, from, to, dt, panOf, speed = Math.abs(to - from) / dt) => {
    if (!dt) return;
    const a = Math.min(from, to), b = Math.max(from, to), quiet = speed > fastest;
    for (const bed of beds) {
      const span = quiet ? null : spans.find((s) => s[0] === bed && b > s[1] && a < s[2]);
      sound.bed(bed, span ? Math.min(1, speed) * span[3] : 0, gain);
    }
    if (a === b || quiet) return;
    for (const s of sounds) if (s.u > a && s.u <= b) sound.piece(s.voice, panOf(s), to < from, gain * (s.loud || 1));
  };
}
