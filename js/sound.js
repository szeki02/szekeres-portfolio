// Sound: the theme song of the section on screen, or of the last one before it that has a song, its
// player above the HUD, the stone sounds of the hero cube and the sounds of the two model
// animations (Design Studio IV and V). Browsers keep a page silent until the visitor clicks, taps or presses a key,
// so everything waits for the first of those (scrolling does not count).
import { SONGS, sectionsOf } from './songs.js';
import { light } from './device.js';
import { t as tr } from './i18n.js';

const SONG_DIR = 'assets/audio/songs/';
const MUSIC = 0.55, EFFECTS = 0.5;   // levels
const FADE = 0.6;      // seconds, into silence for the mute button and hidden tabs
// from one song into the next: both play at once. The old one sinks and dulls, as if moving to another room,
// while the new one rises. A song with a hushed opening sets `under`, so the old one lingers beneath it.
const RISE = 0.8, SINK = 1.3;   // time constants, seconds
const OPEN = 20000, DULL = 500; // Hz, the tone of a song in front and of one that has left
const SETTLE = 400;    // ms a section must hold the screen, so a long jump doesn't start every song it passes
// the moving cube, three endless textures cut from David's recordings: [file, seconds, level, how the level
// follows the speed, lag when rising, lag when falling]; the crumbs keep trickling after the pieces stop
const LAYERS = [
  ['stone-roll.mp3', 8, 0.3, 0.6, 0.08, 0.08],
  ['stone-scrape.mp3', 7, 0.5, 1, 0.05, 0.05],
  ['stone-crumble.mp3', 6, 0.9, 0.8, 0.08, 0.35],
];
// stone-knock.mp3 holds single sounds in equal slots: 8 pieces breaking loose, 4 landings, 1 burst of crumbs
const SLOT = 1.8, BREAK = 0, LAND = 8, CRUMBS = 12;
// model-pieces.mp3, the pieces of the animated models: four takes of each voice in equal slots
const PIECE_SLOT = 0.6, TAKES = 4;
const PIECES = { fence: [0, 0.75], board: [1, 0.5], block: [2, 0.7], steel: [3, 0.3], tick: [4, 0.3], puff: [5, 0.4], pencil: [6, 0.28],
  wood: [7, 0.5], crack: [8, 0.4], thatch: [9, 0.3], rubble: [10, 0.6] };   // [place, level]
// endless textures under them: [file, seconds, level, lag when rising, lag when falling]
const BEDS = {
  brush: ['model-sweep.mp3', 6, 0.35, 0.08, 0.15],
  water: ['model-water.mp3', 9, 0.8, 0.4, 0.4],
  birds: ['birds.mp3', 26, 0.6, 0.6, 0.4],   // cut from David's recording of garden birds
  crumble: ['stone-crumble.mp3', 6, 0.7, 0.08, 0.3],
  factory: ['factory.mp3', 16, 0.3, 0.6, 0.6],   // David's industrial ambience, around the GRID 808 component library
};
// paper.mp3, the sketches: nine rustles and page turns cut from David's two recordings, in equal slots
const SHEET_SLOT = 1.1, SHEETS = 9;
// machine.mp3, the component library of GRID 808, cut from David's industrial recordings: blows and full strokes of a
// metal stamp, bursts of air, and a machine running. [start of the first take, takes, seconds apart, level]
const COGS = { part: [0, 5, 0.5, 0.4], stamp: [2.5, 5, 1.5, 0.55], air: [10, 2, 0.7, 0.35], motor: [11.4, 2, 2.6, 0.35] };
// what each unit is built with, in turn, and how fast its recordings run: big units sound lower
const UNITS = [[['part'], 0.8], [['part'], 1.15], [['part'], 0.7], [['part', 'part', 'air'], 1], [['air', 'part'], 1.05]];

export function createSound(root) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!root || !AC) return { start() {}, show() {}, slide() {}, knock() {}, duck() {}, cue() {}, piece() {}, bed() {}, paper() {}, assemble() {}, hold() {}, delay: () => 0, turn() {}, muted: () => false };

  const el = (s) => root.querySelector(s);
  const now = el('.player__now'), btn = el('.player__mute'), label = el('.player__label'), title = el('.player__title'), by = el('.player__by'), info = el('.player__info');
  const store = { get: () => { try { return localStorage.getItem('sound'); } catch { return null; } }, set: (v) => { try { localStorage.setItem('sound', v); } catch { /* private window */ } } };

  let on = store.get() !== 'off';   // the visitor's choice, kept between visits
  let started = false;              // the loader has lifted
  let song = null;
  const failed = new Set();         // songs whose file could not be had
  let section = null;
  let ctx, early, tapes, reel, decks = [], music, ducker, effects, layers = [], knockBuf, pieceBuf, paperBuf, cogBuf;
  const beds = {};
  let settle, swap, projects = null;
  const atHome = () => !section || section === SONGS[0].section || section === 'about';
  let deck = null;                  // what plays the song in front: one of the tapes or the reel, below

  const awake = () => !!ctx && ctx.state === 'running';
  const ramp = (param, v, t = FADE / 3) => param.setTargetAtTime(v, ctx.currentTime, t);

  /* ---------------- player ---------------- */
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function draw() {
    root.classList.toggle('is-muted', !on);
    label.textContent = tr(on ? 'Mute' : 'Unmute');
    now.hidden = !song || failed.has(song);   // a song whose file is not on the server is left out
    if (now.hidden) return;
    const playing = on && awake() && deck && !deck.paused && deck.song === song && !failed.has(song);
    root.classList.toggle('is-playing', playing);
    title.textContent = song.title;
    by.textContent = song.by;
    info.textContent = failed.has(song) ? tr('File missing') : !on ? tr('Muted') : !awake() ? tr('Click for sound') : clock(deck && deck.song === song ? deck.time : 0);
  }

  // the song in front can't be had: the one before it still has to leave
  function missing(d, url) {
    console.warn('song unavailable', url);
    if (d !== deck) return;
    failed.add(d.song);
    sync();
  }

  // every deck has its own volume and tone, so two songs can overlap
  function strip(make) {
    const gain = ctx.createGain(), tone = ctx.createBiquadFilter();
    gain.gain.value = 0;
    tone.type = 'lowpass'; tone.Q.value = -3; tone.frequency.value = OPEN;
    tone.connect(gain).connect(music);
    const d = make(tone);
    return Object.assign(d, { gain: gain.gain, tone: tone.frequency, song: null, leaving: false, rest: 0, heard: null });
  }

  // tape: streams a song from start to end, over and over, or goes on with its `again` recording
  function makeTape(out) {
    const audio = new Audio();
    let then = null;
    ctx.createMediaElementSource(audio).connect(out);
    const d = {
      play() { audio.play().then(draw, (err) => { if (err.name !== 'AbortError') draw(); }); },
      pause() { audio.pause(); },
      load(url, again) { audio.src = url; then = again; },
      // inside a click or tap: lets phones start this tape later, when a section calls for it
      prime() { if (!audio.src) audio.load(); },
    };
    Object.defineProperties(d, { paused: { get: () => audio.paused }, time: { get: () => audio.currentTime } });
    audio.addEventListener('timeupdate', () => { if (d === deck) draw(); });
    audio.addEventListener('playing', () => arrived(d));
    // reloading, not seeking, so songs also repeat on servers without range requests (serve.ps1)
    audio.addEventListener('ended', () => { if (d === deck) { if (then) { audio.src = then; then = null; } else audio.load(); sync(); } });
    audio.addEventListener('error', () => { if (audio.src) missing(d, audio.src); });
    return d;
  }

  // reel: holds a whole song in memory, for the exact jumps in and out of a song's beat
  const BLEND = 1.4;   // seconds the beat takes to come in or drop out
  const LEAD = 4;      // a jump may land this close before the beat, to hear it come in by itself
  function makeReel(out) {
    let url, buf, src, gain, at = 0, since = 0, wanted = false, beat = null, mode = null;
    const time = () => (src ? at + ctx.currentTime - since : at);
    function begin(from, fade) {
      const t = ctx.currentTime, n = ctx.createBufferSource(), g = ctx.createGain();
      n.buffer = buf;
      g.gain.setValueAtTime(fade ? 0 : 1, t);
      if (fade) g.gain.linearRampToValueAtTime(1, t + fade);
      n.connect(g).connect(out); n.start(t, from);
      // the end of the song: once more from the top, or from the beat where the section wants it
      n.onended = () => { if (src === n) { src = null; begin(mode === 'on' ? beat.at : 0); } };
      src = n; gain = g; at = from; since = t;
    }
    function stop(fade) {
      const t = ctx.currentTime;
      gain.gain.setValueAtTime(1, t);
      gain.gain.linearRampToValueAtTime(0, t + fade);
      src.stop(t + fade);
      src = null;
    }
    // whole phrases away, so the melody carries on unbroken under the change
    const jump = (to) => { stop(BLEND); begin(to, BLEND); };
    function settleBeat() {
      if (!mode) return;
      const t = time(), quietEnd = beat.at - LEAD, P = beat.phrase;
      if (mode === 'on' && t < quietEnd) {
        if (src) jump(t + Math.ceil((quietEnd - t) / P) * P); else at = beat.at;
      } else if (mode === 'off' && t >= quietEnd) {
        // back to the first phrase, past the opening swell; repeats for as long as the section lasts
        const to = t % P < 5 ? t % P + P : t % P;
        if (src) jump(to); else at = to;
      }
    }
    setInterval(() => { if (src && d === deck) { settleBeat(); draw(); } }, 250);
    const d = {
      load(u) {
        if (u === url) return;   // heard before: it goes on where it was
        url = u; buf = null; at = 0;
        fetch(u).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => ctx.decodeAudioData(b))
          .then((b) => { buf = b; if (wanted) d.play(); }).catch(() => missing(d, u));
      },
      play() { wanted = true; if (buf && !src) { begin(at); draw(); } if (src) arrived(d); },
      pause() { wanted = false; if (src) { at = time(); stop(0.03); } },
      // m: 'on' or 'off' where the section wants the beat or the quiet part, null to let the song run
      beat(b, m) { beat = b; mode = m; settleBeat(); },
    };
    Object.defineProperties(d, { paused: { get: () => !src }, time: { get: time } });
    return d;
  }

  // the reel for phones: a whole song in memory is far too much there, so two players stream it and hand over to each
  // other at the same jumps. The next one waits, ready, at the spot where it has to take over
  function makeRelay(out) {
    let url, beat = null, mode = null, wanted = false, front = null, next = null, timer = 0, at = 0;
    const players = [0, 1].map(() => {
      const audio = new Audio(), gain = ctx.createGain();
      ctx.createMediaElementSource(audio).connect(gain).connect(out);
      return { audio, gain: gain.gain, rest: 0 };
    });
    const time = () => (front ? front.audio.currentTime : at);
    const fade = (p, v, seconds) => {
      const t = ctx.currentTime;
      p.gain.cancelScheduledValues(t); p.gain.setValueAtTime(p.gain.value, t); p.gain.linearRampToValueAtTime(v, t + seconds);
    };
    const quit = () => { clearTimeout(timer); if (next) next.audio.pause(); next = null; };
    // to(): the place in the song to go on from, asked again at the last moment as the song in front keeps running
    function begin(to, seconds) {
      quit();
      const p = next = players.find((x) => x !== front), a = p.audio, ahead = front ? 0.6 : 0;
      clearTimeout(p.rest);
      if (a.src !== new URL(url, location.href).href) a.src = url;
      const enter = () => {
        if (next !== p) return;
        const wait = front ? (a.currentTime - to()) * 1000 : 0;   // until the song in front reaches the same note
        timer = setTimeout(() => {
          if (next !== p || !wanted) return;
          a.play().then(() => {
            if (next !== p) return;
            const old = front;
            front = p; next = null;
            fade(p, 1, seconds || 0.03);
            if (old) { fade(old, 0, seconds); old.rest = setTimeout(() => { if (front !== old) old.audio.pause(); }, seconds * 1000 + 100); }
            if (d === deck) { arrived(d); draw(); }
          }, () => { if (next === p) next = null; draw(); });
        }, Math.max(0, Math.min(1500, wait)));
      };
      const seek = () => {
        if (next !== p) return;
        const spot = to() + ahead;
        if (Math.abs(a.currentTime - spot) < 0.05) { enter(); return; }
        a.addEventListener('seeked', enter, { once: true });
        a.currentTime = spot;
      };
      if (a.readyState >= 1) seek();
      else { a.addEventListener('loadedmetadata', seek, { once: true }); a.load(); }
    }
    function settleBeat() {
      if (!mode || next) return;
      const t = time(), quietEnd = beat.at - LEAD, P = beat.phrase;
      let to = null;
      if (mode === 'on' && t < quietEnd) to = front ? t + Math.ceil((quietEnd - t) / P) * P : beat.at;
      else if (mode === 'off' && t >= quietEnd) to = t % P < 5 ? t % P + P : t % P;
      if (to === null) return;
      if (front) { const shift = to - t; begin(() => time() + shift, BLEND); } else at = to;
    }
    players.forEach((p) => {
      p.gain.value = 0;
      p.audio.addEventListener('timeupdate', () => { if (p === front && d === deck) { settleBeat(); draw(); } });
      p.audio.addEventListener('error', () => { if (p.audio.src && (p === front || p === next)) { next = null; missing(d, url); } });
      p.audio.addEventListener('ended', () => {
        if (p !== front) return;
        front = null; at = mode === 'on' ? beat.at : 0;
        if (wanted) begin(() => at, 0);
      });
    });
    const d = {
      load(u) { if (u === url) return; url = u; at = 0; },
      play() { wanted = true; if (front && !front.audio.paused) arrived(d); else if (!next) { front = null; begin(() => at, 0); } },
      pause() { wanted = false; at = time(); quit(); players.forEach((p) => { p.audio.pause(); p.gain.cancelScheduledValues(0); p.gain.value = 0; }); front = null; },
      prime() { players.forEach((p) => { if (!p.audio.src) p.audio.load(); }); },
      beat(b, m) { beat = b; mode = m; settleBeat(); },
    };
    Object.defineProperties(d, { paused: { get: () => !wanted }, time: { get: time } });
    return d;
  }

  function play() {
    if (song.beat) deck.beat(song.beat, ['on', 'off'].find((m) => song.beat[m].includes(section)) || null);
    deck.play();
  }
  function leave(d, sink) {
    if (d.leaving) return;
    d.leaving = true; d.heard = null;
    ramp(d.gain, 0, sink); ramp(d.tone, DULL, sink);
    clearTimeout(d.rest);
    d.rest = setTimeout(() => d.pause(), sink * 6000);
  }
  // the song on this deck can be heard, so nothing falls silent while a file is still on its way
  function arrived(d) {
    if (!d.heard || d !== deck) return;
    d.heard(); d.heard = null;
  }
  function change() {
    const old = decks.filter((d) => d !== deck && !d.paused);
    if (deck && !deck.paused) old.push(deck);
    // a song that is still on its way out turns around; otherwise the freest tape takes it
    let next = song.beat ? reel : tapes.find((d) => d.song === song && !d.paused);
    const back = !!next && !next.paused;
    if (!next) next = tapes.find((d) => d.paused && d !== deck) || tapes.filter((d) => d !== deck).sort((a, b) => a.gain.value - b.gain.value)[0];
    clearTimeout(next.rest);
    next.leaving = false;
    if (!back) {
      const t = ctx.currentTime;
      [[next.gain, 0], [next.tone, OPEN]].forEach(([p, v]) => { p.cancelScheduledValues(t); p.setValueAtTime(v, t); });
      next.load(SONG_DIR + encodeURIComponent(song.file), song.again && SONG_DIR + encodeURIComponent(song.again));
    }
    next.song = song;
    deck = next;
    const others = old.filter((d) => d !== next), level = song.level || 1, under = song.under;
    next.heard = () => {
      // from its very start a song needs no fade, unless it has to grow out of another
      ramp(next.gain, level, !others.length && next !== reel ? 0.02 : under ? RISE / 2 : RISE);
      ramp(next.tone, OPEN, 0.3);
      others.forEach((d) => leave(d, under || SINK));
    };
    play();
    if (back) arrived(next);
  }
  // bring what is heard in line with the section on screen, the switch and the tab
  function sync() {
    draw();
    if (!ctx) return;
    if (!document.hidden) Object.entries(held).forEach(([name, v]) => bed(name, v));
    clearTimeout(swap);
    if (!(started && on && !document.hidden && song && !failed.has(song))) {
      ramp(music.gain, 0);
      swap = setTimeout(() => { decks.forEach((d) => d.pause()); draw(); }, FADE * 1000);
      return;
    }
    ramp(music.gain, MUSIC);
    if (deck && deck.song === song) play(); else change();
    draw();
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) { slide(0); Object.keys(beds).forEach((b) => bed(b, 0)); } sync(); });
  function turn(v) {
    on = v;
    store.set(on ? 'on' : 'off');
    if (!started && on) { early = early || new AC(); early.resume(); }   // asked for before the page is up: let in now
    if (ctx) ramp(effects.gain, on ? EFFECTS : 0, 0.05);
    if (on && ctx) wake(); else sync();
  }
  btn.addEventListener('click', () => turn(!on));

  /* ---------------- first click, tap or key ---------------- */
  const GESTURES = ['pointerup', 'keydown'];
  function wake() { ctx.resume(); tapes.forEach((d) => d.prime()); if (reel.prime) reel.prime(); sync(); }
  const listen = (f) => GESTURES.forEach((g) => document[f](g, gesture, true));
  function gesture(e) {
    if (btn.contains(e.target)) return;
    if (awake()) listen('removeEventListener');   // let in by the opening note already; this one is for the tapes
    wake();
  }

  function start() {
    started = true;
    ctx = early || new AC();
    music = ctx.createGain(); music.gain.value = MUSIC;
    ducker = ctx.createGain();
    music.connect(ducker).connect(ctx.destination);
    // three tapes: quick scrolling can start a song while two others are still leaving
    tapes = [0, 1, 2].map(() => strip(makeTape)); reel = strip(light ? makeRelay : makeReel); decks = [...tapes, reel];
    effects = ctx.createGain(); effects.gain.value = on ? EFFECTS : 0; effects.connect(ctx.destination);
    // on phones the effects are kept at half the sampling rate, which halves their memory
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const decoder = light && Offline ? new Offline(1, 1, 24000) : ctx;
    const load = (file) => fetch(`assets/audio/${file}`).then((r) => { if (!r.ok) throw new Error(`${file} ${r.status}`); return r.arrayBuffer(); }).then((b) => decoder.decodeAudioData(b));
    LAYERS.forEach(([file, seconds, level, curve, rise, fall]) => load(file).then((buf) => {
      const src = ctx.createBufferSource(), gain = ctx.createGain();
      gain.gain.value = 0;
      src.buffer = buf; src.loop = true;
      // each file overlaps itself by 0.4 s: looping inside it skips the silence mp3 adds at the ends
      src.loopStart = 0.2; src.loopEnd = 0.2 + seconds;
      src.connect(gain).connect(effects); src.start(0, 0.2);
      layers.push({ src, gain, level, curve, rise, fall });
    }).catch((err) => console.warn('stone sound unavailable', err)));
    load('stone-knock.mp3').then((buf) => { knockBuf = buf; }).catch((err) => console.warn('knock unavailable', err));

    // what the projects sound like: at once, or on a phone when the first of them comes up
    projects = () => {
    projects = null;
    load('model-pieces.mp3').then((buf) => { pieceBuf = buf; }).catch((err) => console.warn('model sounds unavailable', err));
    load('paper.mp3').then((buf) => { paperBuf = buf; }).catch((err) => console.warn('paper sounds unavailable', err));
    load('machine.mp3').then((buf) => { cogBuf = buf; }).catch((err) => console.warn('machine sounds unavailable', err));
    Object.entries(BEDS).forEach(([name, [file, seconds, level, rise, fall]]) => load(file).then((buf) => {
      const src = ctx.createBufferSource(), gain = ctx.createGain();
      gain.gain.value = 0;
      src.buffer = buf; src.loop = true; src.loopStart = 0.2; src.loopEnd = 0.2 + seconds;
      src.connect(gain).connect(effects); src.start(0, 0.2);
      beds[name] = { gain: gain.gain, level, rise, fall, at: 0 };
      if (name in held) bed(name, held[name]);
    }).catch((err) => console.warn('model texture unavailable', err)));
    };
    if (!light || !atHome()) projects();

    ctx.addEventListener('statechange', () => { listen(awake() ? 'removeEventListener' : 'addEventListener'); sync(); });
    listen('addEventListener');
    sync();
  }

  /* ---------------- stone ---------------- */
  // v: how fast the pieces are sliding, 1 = the whole cube coming apart in a second
  let sliding = 0;
  function slide(v) {
    if (!layers.length || !awake()) return;
    const s = v < 0.004 ? 0 : Math.min(1, v);
    if (!s && !sliding) return;
    layers.forEach(({ src, gain, level, curve, rise, fall }) => {
      ramp(gain.gain, level * Math.pow(s, curve), s > sliding ? rise : fall);
      ramp(src.playbackRate, 0.9 + 0.15 * s, 0.12);
    });
    sliding = s;
  }
  function hit(slot, level, delay = 0) {
    const n = ctx.createBufferSource(), g = ctx.createGain();
    n.buffer = knockBuf;
    n.playbackRate.value = 0.94 + Math.random() * 0.12;   // never quite the same twice
    g.gain.value = level;
    n.connect(g).connect(effects); n.start(ctx.currentTime + delay, slot * SLOT, SLOT - 0.05);
  }
  // a piece breaking loose or landing back in its seat; order 0..7 is its place in the assembly,
  // so 7 is the first to leave and the last to return, and brings the burst of crumbs
  function knock(order, landing, delay = 0) {
    if (!knockBuf || !on) return;
    if (!awake()) {
      // the click that moved the piece may be the very one that lets sound in
      if (navigator.userActivation && navigator.userActivation.isActive) ctx.resume().then(() => { if (awake()) knock(order, landing, delay); });
      return;
    }
    if (landing) hit(LAND + order % 4, 0.34, delay); else hit(BREAK + 7 - order, 0.26, delay);
    if (order === 7) hit(CRUMBS, 0.45, delay);
  }

  /* ---------------- animated models ---------------- */
  // one piece of the model arriving or leaving; when many move at once a few of them speak for the rest
  const spoke = {};
  function piece(voice, pan, back, gain = 1) {
    if (!pieceBuf || !on || !awake()) return;
    const t = ctx.currentTime;
    if (t < (spoke[voice] || 0)) return;
    spoke[voice] = t + 0.045 + Math.random() * 0.05;
    const [place, level] = PIECES[voice];
    const n = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner();
    n.buffer = pieceBuf;
    n.playbackRate.value = (back ? 0.88 : 1) * (0.95 + Math.random() * 0.1);
    g.gain.value = gain * level * (0.75 + Math.random() * 0.25);
    p.pan.value = pan;
    n.connect(g).connect(p).connect(effects);
    n.start(t, (place * TAKES + Math.floor(Math.random() * TAKES)) * PIECE_SLOT, PIECE_SLOT - 0.02);
  }
  // hold a texture at v, 0 to 1; lag: how fast it follows, [rising, falling], where the usual is too slow
  function bed(name, v, gain = 1, lag = null) {
    const b = beds[name];
    if (!b || !awake()) return;
    const s = v < 0.01 ? 0 : Math.min(1, v);
    if (s === b.at) return;
    ramp(b.gain, gain * b.level * Math.sqrt(s), s > b.at ? (lag ? lag[0] : b.rise) : (lag ? lag[1] : b.fall));
    b.at = s;
  }

  // the same, set once: it waits for sound to be let in, and comes back with the tab
  const held = {};
  function hold(name, v) { held[name] = v; if (!document.hidden) bed(name, v); }

  /* ---------------- sketches ---------------- */
  // a sketch opens: one of the sheets at random, never the same twice in a row
  let sheet = -1;
  function paper() {
    if (!paperBuf || !on) return;
    ctx.resume().then(() => {   // opening it may be the very click that lets sound in
      sheet = sheet < 0 ? Math.floor(Math.random() * SHEETS) : (sheet + 1 + Math.floor(Math.random() * (SHEETS - 1))) % SHEETS;
      const n = ctx.createBufferSource(), g = ctx.createGain();
      n.buffer = paperBuf;
      n.playbackRate.value = 0.95 + Math.random() * 0.1;
      g.gain.value = 0.9;
      n.connect(g).connect(effects); n.start(0, sheet * SHEET_SLOT, SHEET_SLOT - 0.03);
    });
  }

  /* ---------------- component library ---------------- */
  // a unit draws itself: a machine runs, its parts are struck in at the given times (seconds from now) and the stamp
  // comes down at `done`. Units that draw together share one machine and one stamp, and their parts make way for each other
  const running = new Map();   // unit: what it still has to play
  function assemble(unit, times, done, pan) {
    (running.get(unit) || []).forEach((h) => { ramp(h.g.gain, 0, 0.015); h.n.stop(ctx.currentTime + 0.08); });   // drawn again: from the start
    running.delete(unit);
    if (!cogBuf || !on || !awake()) return;
    const now = ctx.currentTime, mine = [];
    const free = (t, kind, gap) => ![...running.values()].flat().some((h) => h.kind === kind && Math.abs(h.t - t) < gap);
    const [parts, pace] = UNITS[unit % UNITS.length];
    const add = (voice, t, kind = voice) => {
      const [start, takes, apart, level] = COGS[voice];
      const n = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner();
      n.buffer = cogBuf;
      n.playbackRate.value = (voice === 'motor' ? 1 : pace) * (0.96 + Math.random() * 0.08);
      g.gain.value = level * (0.8 + Math.random() * 0.2); p.pan.value = pan;
      n.connect(g).connect(p).connect(effects); n.start(t, start + Math.floor(Math.random() * takes) * apart, apart - 0.03);
      mine.push({ kind, t, n, g });
    };
    running.set(unit, mine);
    if (free(now, 'motor', 1)) add('motor', now);
    times.forEach((s, i) => { if (free(now + s, 'struck', 0.09)) add(parts[i % parts.length], now + s, 'struck'); });
    if (free(now + done, 'stamp', 0.5)) add('stamp', now + done);
  }

  /* ---------------- project cues ---------------- */
  // short, soft and without a melody, so they sit under any song: [frequency, length, level]
  const CUES = { point: [620, 0.07, 0.1], open: [310, 0.22, 0.2] };
  let cued = 0;
  function cue(kind) {
    if (!ctx || !on) return;
    const [f, len, level] = CUES[kind];
    const tone = () => {
      const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f * 1.25, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
    };
    if (kind === 'open') { ctx.resume().then(tone); return; }   // may be the very click that lets sound in
    // sweeping across the pieces gives separate ticks, not a rattle
    if (!awake() || performance.now() - cued < 90) return;
    cued = performance.now();
    tone();
  }

  return {
    start, slide, knock, cue, piece, bed, paper, assemble, hold,
    muted: () => !on,
    turn,   // sound on (true) or off, as the mute button does
    // seconds from asking for a sound to hearing it: most of it is the speakers, wireless ones above all
    delay: () => (awake() ? Math.min(0.3, ctx.outputLatency || ctx.baseLatency || 0) : 0),
    // the section whose song should play
    show(id) {
      clearTimeout(settle);
      settle = setTimeout(() => {
        section = id;
        if (projects && !atHome()) projects();
        song = SONGS.find((s) => sectionsOf(s).includes(id)) || null;
        sync();
      }, SETTLE);
    },
    // hold the music back while something else plays
    duck(seconds) {
      if (!ctx) return;
      const g = ducker.gain, t = ctx.currentTime;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(0.15, t, 0.08);
      g.setTargetAtTime(1, t + seconds, 0.4);
    },
  };
}
