// =====================================================================
// "Our song": an original, festive South-Indian temple-wedding piece
// ("mangala isai") in raga Kalyani, Adi talam, synthesised live with
// Web Audio. No samples, no copyright.
//
//   NADASWARAM pair (bright double-reed: saw + pulse through reed formants,
//   breath on the attack, slides, late fast vibrato, trills) · OTTU reed drone
//   on Sa–Pa · THAVIL (right-hand stick cracks + left-hand palm booms) with
//   korvai fills and a "getti melam" climax · JALRA cymbals on the talam
//
// The loop starts on a strong downbeat (thavil + nadaswaram on Sa') so sound
// begins the instant start() is called. Bars are scheduled a little ahead of
// time (not the whole loop at once), so the first note is never held up.
//
// API:  const m = createMelody();  m.unlock();  m.start();  m.stop();  m.isPlaying;  m.setVolume(0.35);  m.destroy();
// createTrack(src) gives the same API for a real MP3 (used when `music` is set in config).
// =====================================================================

const BPM = 144;
const BEAT = 60 / BPM;
const AVARTANAM = 8; // Adi talam: 8 beats
const BAR = BEAT * AVARTANAM;
const SA = 293.66; // D4 is Sa
const SWARA = { S: 0, R: 2, G: 4, M: 6, P: 7, D: 9, N: 11 }; // Kalyani (M2)

// Nadaswaram melody, one string per avartanam (8 beats): "note:beats".
// ".N" lower octave, "S'" upper octave. "~" slide into the note, "*" late vibrato on a held note,
// "^" trill with the swara just below (the getti-melam climax).
const HOOK = [
  "S':1 N:.5 D:.5 P:1 M:.5 G:.5 ~P:2 D:.5 N:.5 S':1",
  "R':.5 S':.5 N:.5 D:.5 P:.5 M:.5 G:.5 R:.5 ~G:1 M:.5 P:.5 *P:2",
];
const LEAD = [
  ...HOOK, //                                                                  1-2  hook
  "G:.5 M:.5 P:.5 D:.5 N:.5 S':.5 R':.5 G':.5 *S':3 N:.5 D:.5", //            3    climb
  'P:.5 D:.5 N:.5 D:.5 P:.5 M:.5 G:.5 M:.5 ~P:1 G:.5 R:.5 *S:2', //           4    answer
  ...HOOK, //                                                                  5-6  hook
  "~S':1 R':1 ~G':2 R':.5 S':.5 N:.5 S':.5 *R':2", //                          7    high phrase
  "G':.5 R':.5 S':.5 N:.5 ~S':1 D:.5 P:.5 *N:2 D:.5 N:.5 S':1", //            8
  "S:.25 R:.25 G:.25 M:.25 P:.25 D:.25 N:.25 S':.25 R':.25 S':.25 N:.25 D:.25 P:.25 M:.25 G:.25 R:.25 ~G:1 P:1 *S':2", // 9 runs
  "S':.25 N:.25 D:.25 P:.25 D:.25 N:.25 S':.25 R':.25 G':.25 R':.25 S':.25 N:.25 D:.25 P:.25 M:.25 G:.25 *P:4", //       10
  "*S':4 ~R':1 S':1 N:1 S':1", //                                              11   getti melam
  "^S':6 N:1 S':1", //                                                         12   trill over the thavil roll
  HOOK[0], //                                                                  13   hook returns
  "N:.5 D:.5 P:.5 M:.5 G:.5 M:.5 P:.5 D:.5 N:1 D:.5 N:.5 ~S':1 P:.5 N:.5", // 14   cadence → Sa' at the top
];
const BARS = LEAD.length; // 14 avartanams = 112 beats ≈ 46.7 s
const BEATS = BARS * AVARTANAM;
const LOOP = BEATS * BEAT;
const DOUBLED = new Set([0, 1, 4, 5, 10, 11, 12]); // the second nadaswaram joins the hook and the climax
const GETTI = new Set([10, 11]);
const FILL = new Set([3, 7, 9, 13]); // korvai fills on the last two beats

function parseNote(tok) {
  let n = tok;
  const glide = n.includes('~'); const vib = n.includes('*'); const trill = n.includes('^');
  n = n.replace(/[~*^]/g, '');
  if (n === '-') return { rest: true };
  let oct = 0;
  if (n.startsWith('.')) { oct = -12; n = n.slice(1); }
  if (n.endsWith("'")) { oct = 12; n = n.slice(0, -1); }
  return { semi: SWARA[n] + oct, glide, vib, trill };
}
const hz = (semi) => SA * 2 ** (semi / 12);

/** Per avartanam: [{ semi, beat (within bar), beats, glide, vib, trill, prev }] */
const SCORE = LEAD.map((bar) => {
  let beat = 0;
  return bar.split(' ').map((item) => {
    const [tok, len] = item.split(':');
    const note = { ...parseNote(tok), beat, beats: Number(len) };
    beat += Number(len);
    return note;
  });
});
// previous pitch for slides (wraps around the loop: bar 0 follows the cadence)
SCORE.forEach((bar, b) => bar.forEach((n, i) => {
  const before = i ? bar[i - 1] : SCORE[(b + BARS - 1) % BARS].at(-1);
  n.prev = before && !before.rest ? before.semi : null;
}));

function makeImpulse(ctx, seconds = 1.6, decay = 3.2) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c += 1) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay;
  }
  return buf;
}

function makeNoise(ctx) {
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
  return buf;
}

/** Builds the audio graph on `ctx`; returns schedulers for one avartanam or a whole loop. */
export function buildGraph(ctx, out) {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
  comp.connect(out);
  const dry = ctx.createGain(); dry.gain.value = 0.9; dry.connect(comp);
  const verb = ctx.createConvolver(); verb.buffer = makeImpulse(ctx);
  const wet = ctx.createGain(); wet.gain.value = 0.18;
  verb.connect(wet); wet.connect(comp);
  const bus = ctx.createGain(); bus.connect(dry); bus.connect(verb);
  const drums = ctx.createGain(); drums.gain.value = 0.8; drums.connect(dry);
  const drumVerb = ctx.createGain(); drumVerb.gain.value = 0.16; drums.connect(drumVerb); drumVerb.connect(verb);
  const noise = makeNoise(ctx);

  const sources = new Set();
  const play = (node, t0, t1) => {
    node.start(t0); node.stop(t1);
    sources.add(node);
    node.onended = () => sources.delete(node);
  };

  // ---- nadaswaram voice: reed saturation + two formants + a little direct body, panned
  function makeVoice(pan, level) {
    const input = ctx.createGain();
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i += 1) { const x = (i / 511.5) - 1; curve[i] = Math.tanh(2.2 * x) / Math.tanh(2.2); }
    shaper.curve = curve;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 280;
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 1250; f1.Q.value = 1.5;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 2850; f2.Q.value = 2.4;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6500; lp.Q.value = 0.4;
    const g1 = ctx.createGain(); g1.gain.value = 1.15;
    const g2 = ctx.createGain(); g2.gain.value = 0.75;
    const gd = ctx.createGain(); gd.gain.value = 0.32;
    const sum = ctx.createGain(); sum.gain.value = level;
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    input.connect(shaper); shaper.connect(hp);
    hp.connect(f1); f1.connect(g1); g1.connect(sum);
    hp.connect(f2); f2.connect(g2); g2.connect(sum);
    hp.connect(lp); lp.connect(gd); gd.connect(sum);
    if (panner) { panner.pan.value = pan; sum.connect(panner); panner.connect(bus); } else sum.connect(bus);
    return input;
  }
  const lead = makeVoice(-0.18, 1);
  const second = makeVoice(0.22, 0.55);

  /** One reed note. Slides from the previous pitch, flicks in from just above otherwise. */
  function reed(t, n, dur, { vel = 1, dest = lead, cents = 0, gain = 0.2 } = {}) {
    const f = hz(n.semi) * 2 ** (cents / 1200);
    const end = t + dur;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain * vel, t + 0.012);
    g.gain.linearRampToValueAtTime(gain * vel * 0.82, t + 0.08);
    const sus = dur > 0.6 ? 0.95 : 0.82;
    if (dur > 0.6) g.gain.linearRampToValueAtTime(gain * vel * sus, end - 0.05); // long notes swell
    g.gain.setValueAtTime(gain * vel * sus, end - 0.001);
    g.gain.linearRampToValueAtTime(0, end + 0.035);
    g.connect(dest);

    const oscs = [['sawtooth', 0, 0.7], ['square', 4, 0.32]].map(([type, det, amp]) => {
      const o = ctx.createOscillator(); o.type = type; o.detune.value = det;
      const a = ctx.createGain(); a.gain.value = amp;
      o.connect(a); a.connect(g);
      return o;
    });
    oscs.forEach((o) => {
      const fr = o.frequency;
      if (n.glide && n.prev != null) {
        fr.setValueAtTime(hz(n.prev) * 2 ** (cents / 1200), t);
        fr.exponentialRampToValueAtTime(f, t + Math.min(0.09, dur * 0.35));
      } else {
        fr.setValueAtTime(f * 2 ** (0.7 / 12), t); // tiny flick from above, the reed "bite"
        fr.exponentialRampToValueAtTime(f, t + 0.03);
      }
      if (n.trill) { // fast alternation with the semitone below (N–S'), ~13 per second
        const lo = f * 2 ** (-1 / 12);
        for (let k = t + 0.08, up = false; k < end - 0.05; k += 1 / 26, up = !up) fr.setValueAtTime(up ? f : lo, k);
        fr.setValueAtTime(f, end - 0.05);
      }
      play(o, t, end + 0.05);
    });
    if ((n.vib || dur > 0.8) && !n.trill) { // late, fast vibrato on held notes
      const lfo = ctx.createOscillator(); lfo.frequency.value = 6.4;
      const depth = ctx.createGain();
      depth.gain.setValueAtTime(0, t);
      depth.gain.setValueAtTime(0, t + dur * 0.35);
      depth.gain.linearRampToValueAtTime(f * 0.014, t + dur * 0.7);
      lfo.connect(depth); oscs.forEach((o) => depth.connect(o.frequency));
      play(lfo, t, end + 0.05);
    }
    // breath on the attack
    const b = ctx.createBufferSource(); b.buffer = noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = 0.9;
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0, t); bg.gain.linearRampToValueAtTime(0.03 * vel, t + 0.006); bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    b.connect(bp); bp.connect(bg); bg.connect(bus);
    play(b, t, t + 0.1);
  }

  /** Ottu: the drone reed on low Sa and Pa, very quiet. */
  function ottu(t, dur) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.012, t + 0.03);
    g.gain.setValueAtTime(0.012, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.06);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1700; lp.Q.value = 0.7;
    lp.connect(g); g.connect(bus);
    [[-12, -3], [-5, 4]].forEach(([s, c]) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(s); o.detune.value = c;
      o.connect(lp); play(o, t, t + dur + 0.08);
    });
  }

  // ---- thavil
  function crack(t, vel, freq = 3300) { // right-hand stick: bright crack + tuned body
    const src = ctx.createBufferSource(); src.buffer = noise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.42 * vel, t + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    src.connect(hp); hp.connect(bp); bp.connect(g); g.connect(drums);
    play(src, t, t + 0.05);
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(360, t); o.frequency.exponentialRampToValueAtTime(300, t + 0.08);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.16 * vel, t + 0.002);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(og); og.connect(drums); play(o, t, t + 0.1);
  }
  function tham(t, vel) { // left-hand palm: deep boom with a pitch drop
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(122, t); o.frequency.exponentialRampToValueAtTime(74, t + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.6 * vel, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    o.connect(g); g.connect(drums); play(o, t, t + 0.45);
    const src = ctx.createBufferSource(); src.buffer = noise;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(0.22 * vel, t + 0.002); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    src.connect(lp); lp.connect(ng); ng.connect(drums); play(src, t, t + 0.04);
  }
  function jalra(t, open) { // small cymbals: inharmonic partials + hiss
    [3480, 5210, 6930].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ctx.createGain(); const dec = open ? 0.38 - i * 0.07 : 0.06;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.011 / (i + 1), t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.connect(g); g.connect(drums); play(o, t, t + dec + 0.02);
    });
    const src = ctx.createBufferSource(); src.buffer = noise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(open ? 0.022 : 0.01, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (open ? 0.16 : 0.04));
    src.connect(hp); hp.connect(g); g.connect(drums); play(src, t, t + 0.18);
  }

  // Groove over one avartanam, in eighths (e = 0..15).
  const THAM = { 0: 1, 3: 0.6, 6: 0.8, 8: 0.9, 11: 0.6, 12: 0.85, 14: 0.7 };
  const ACCENT = new Set([0, 2, 6, 8, 10, 13]);
  function thavilBar(t0, b) {
    const e8 = BEAT / 2;
    if (GETTI.has(b)) { // getti melam: rapid rolls building up, booms on every beat
      const step = BEAT / 8;
      for (let k = 0; k < AVARTANAM * 8; k += 1) {
        const prog = (b === 10 ? 0 : 0.5) + k / (AVARTANAM * 16);
        crack(t0 + k * step, (k % 2 ? 0.32 : 0.48) * (0.6 + 0.4 * prog), k % 4 === 0 ? 3000 : 3700);
      }
      for (let beat = 0; beat < AVARTANAM; beat += 1) tham(t0 + beat * BEAT, beat === 0 ? 1 : 0.75);
      if (b === 11) { tham(t0 + 7.5 * BEAT, 1); crack(t0 + 7.5 * BEAT, 1); }
      return;
    }
    const fill = FILL.has(b);
    for (let e = 0; e < 16; e += 1) {
      const t = t0 + e * e8;
      if (fill && e >= 12) continue;
      if (THAM[e]) tham(t, THAM[e]);
      crack(t, ACCENT.has(e) ? 0.85 : e % 2 ? 0.34 : 0.5, ACCENT.has(e) ? 3100 : 3600);
      if (e === 7 || e === 15) crack(t + e8 / 2, 0.3, 4000); // sixteenth pickups
    }
    if (fill) { // korvai: "ta ka di mi" sixteenths, crescendo, landing booms
      for (let k = 0; k < 16; k += 1) crack(t0 + 6 * BEAT + k * (BEAT / 8), 0.35 + 0.6 * (k / 15), k % 4 === 0 ? 3000 : 3700);
      tham(t0 + 6 * BEAT, 0.8); tham(t0 + 7 * BEAT, 0.85); tham(t0 + 7.5 * BEAT, 1);
    }
  }

  // Adi talam action: clap on 1, 5 and 7 (open jalra), finger counts / waves closed, light offbeats.
  function talamBar(t0) {
    for (let beat = 0; beat < AVARTANAM; beat += 1) {
      jalra(t0 + beat * BEAT, beat === 0 || beat === 4 || beat === 6);
      jalra(t0 + (beat + 0.5) * BEAT, false);
    }
  }

  /** Schedules avartanam `b` (0..BARS-1) starting at time t0. */
  function scheduleBar(t0, b) {
    SCORE[b].forEach((n) => {
      if (n.rest) return;
      const vel = n.beat === 0 ? 1 : n.beat % 1 === 0 ? 0.92 : 0.8;
      const dur = n.beats * BEAT;
      reed(t0 + n.beat * BEAT, n, dur, { vel });
      if (DOUBLED.has(b)) reed(t0 + n.beat * BEAT + 0.012, n, dur, { vel: vel * 0.9, dest: second, cents: 7 });
    });
    ottu(t0, BAR);
    thavilBar(t0, b);
    talamBar(t0);
  }

  function scheduleLoop(t0) {
    for (let b = 0; b < BARS; b += 1) scheduleBar(t0 + b * BAR, b);
  }

  function stopAll() {
    sources.forEach((s) => { try { s.stop(); } catch { /* already stopped */ } });
    sources.clear();
  }

  return { scheduleBar, scheduleLoop, stopAll };
}

/** Visibility handling shared by both engines: pause while the tab is hidden. */
function withVisibility(engine) {
  let pausedByHide = false;
  const onVis = () => {
    if (document.hidden && engine.isPlaying) { pausedByHide = true; engine.stop(); }
    else if (!document.hidden && pausedByHide) { pausedByHide = false; engine.start(); }
  };
  document.addEventListener('visibilitychange', onVis);
  const destroy = engine.destroy;
  engine.destroy = () => { document.removeEventListener('visibilitychange', onVis); destroy?.(); };
  return engine;
}

export function createMelody({ volume = 0.35 } = {}) {
  let ctx = null; let master = null; let graph = null;
  let playing = false; let vol = volume;
  let timer = 0; let fadeTimer = 0; let nextTime = 0; let nextBar = 0;

  const ensure = () => {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint: 'interactive' });
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    graph = buildGraph(ctx, master);
  };
  // Lookahead scheduler: book avartanams ~2 s ahead on the audio clock (never the whole loop at once,
  // so the first bar is ready immediately and timing never drifts).
  const tick = () => {
    if (!ctx) return;
    while (nextTime < ctx.currentTime + 2) {
      graph.scheduleBar(nextTime, nextBar);
      nextTime += BAR; nextBar = (nextBar + 1) % BARS;
    }
  };

  // Unlock on the first touch anywhere: build the graph and resume the context silently,
  // so the envelope tap that follows starts the music with no set-up delay.
  const unlockEvents = ['pointerdown', 'touchstart', 'keydown'];
  const unlock = () => {
    try { ensure(); if (ctx.state !== 'running') ctx.resume?.(); } catch { /* audio not available */ }
    unlockEvents.forEach((ev) => document.removeEventListener(ev, unlock, true));
  };
  unlockEvents.forEach((ev) => document.addEventListener(ev, unlock, { capture: true, passive: true }));

  const engine = {
    get isPlaying() { return playing; },
    unlock,
    start() {
      if (playing) return;
      ensure();
      playing = true;
      clearTimeout(fadeTimer);
      graph.stopAll();
      if (ctx.state !== 'running') ctx.resume?.();
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(vol, now + 0.12);
      // First sound: thavil + nadaswaram downbeat on Sa'. 40 ms lead covers booking the first bar (~20 ms on a laptop).
      nextTime = now + 0.04; nextBar = 0;
      tick();
      clearInterval(timer);
      timer = setInterval(tick, 250);
    },
    stop() {
      if (!playing) return;
      playing = false;
      clearInterval(timer);
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(0, now + 0.8);
      fadeTimer = setTimeout(() => { if (!playing) { graph.stopAll(); ctx.suspend?.(); } }, 900);
    },
    setVolume(v) {
      vol = v;
      if (playing && ctx) master.gain.setTargetAtTime(v, ctx.currentTime, 0.3);
    },
    destroy() {
      unlockEvents.forEach((ev) => document.removeEventListener(ev, unlock, true));
      clearInterval(timer); clearTimeout(fadeTimer); graph?.stopAll(); ctx?.close?.(); ctx = null; playing = false;
    },
  };
  return withVisibility(engine);
}

/**
 * Same API for a real audio file (when `music` is set in src/config/wedding.js).
 * `ready` resolves true once the file can play, false if it is missing or unplayable.
 */
export function createTrack(src, { volume = 0.5 } = {}) {
  const audio = new Audio();
  audio.loop = true; audio.preload = 'auto';
  let playing = false; let vol = volume; let raf = 0;
  const ready = new Promise((resolve) => {
    audio.addEventListener('canplay', () => resolve(true), { once: true });
    audio.addEventListener('error', () => resolve(false), { once: true });
  });
  audio.src = src;
  const fadeTo = (target, ms, done) => {
    cancelAnimationFrame(raf);
    const from = audio.volume; const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      audio.volume = from + (target - from) * k;
      if (k < 1) raf = requestAnimationFrame(step); else done?.();
    };
    raf = requestAnimationFrame(step);
  };
  const engine = {
    get isPlaying() { return playing; },
    ready,
    unlock() {},
    start() {
      if (playing) return;
      playing = true; audio.volume = vol * 0.3;
      audio.play().then(() => fadeTo(vol, 150)).catch(() => { playing = false; });
    },
    stop() {
      if (!playing) return;
      playing = false;
      fadeTo(0, 800, () => { if (!playing) audio.pause(); });
    },
    setVolume(v) { vol = v; if (playing) audio.volume = v; },
    destroy() { cancelAnimationFrame(raf); audio.pause(); audio.removeAttribute('src'); audio.load(); playing = false; },
  };
  return withVisibility(engine);
}

export const MELODY_INFO = {
  bpm: BPM, loopSeconds: LOOP, raga: 'Kalyani', tala: 'Adi talam (8 beats)', style: 'Nadaswaram + thavil (mangala isai)',
  barBeats: LEAD.map((bar) => bar.split(' ').reduce((s, x) => s + Number(x.split(':')[1]), 0)),
};
