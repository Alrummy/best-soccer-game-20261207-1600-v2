// Boot and the fixed-step loop. Query flags: ?seed=N and ?shot=start|play|end.
// In shot mode the scene is staged and painted synchronously, then twice more on rAF, so a
// headless screenshot never catches an empty canvas.

import { CFG } from './config.js';
import { createWorld, step, beginMatch } from './world.js';
import { Input } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('pitch');
const params = new URLSearchParams(location.search);
const seed = Math.max(1, Number(params.get('seed')) || 1);
const shot = params.get('shot');

const world = createWorld(seed);
const renderer = createRenderer(canvas, seed);
const input = new Input(canvas);
const audio = createAudio(seed);

let paused = false;
let uiTime = 0;
let lastTs = 0;
let acc = 0;
let pendingKick = false;

function fitCanvas() {
  const scale = Math.min(window.innerWidth / CFG.width, window.innerHeight / CFG.height);
  canvas.style.width = `${Math.max(320, CFG.width * scale)}px`;
  canvas.style.height = `${Math.max(180, CFG.height * scale)}px`;
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

// ---------------------------------------------------------------- sound

function createAudio(seedValue) {
  let ctx = null;
  let master = null;
  let dead = false;
  let noiseCache = null;
  const rand = (() => {
    let a = (seedValue * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })();

  function unlock() {
    if (dead) return null;
    try {
      if (!ctx) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) {
          dead = true;
          return null;
        }
        ctx = new Ctor();
        master = ctx.createGain();
        master.gain.value = 0.26;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    } catch (err) {
      dead = true;
      return null;
    }
  }

  function noise(c, dur) {
    if (!noiseCache || noiseCache.duration < dur) {
      const n = Math.max(1, Math.floor(c.sampleRate * 2.2));
      const buf = c.createBuffer(1, n, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i += 1) d[i] = rand() * 2 - 1;
      noiseCache = buf;
    }
    return noiseCache;
  }

  function thump(vol = 0.5, f0 = 160, dur = 0.12) {
    const c = unlock();
    if (!c) return;
    try {
      const t = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(46, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + dur + 0.03);
      const src = c.createBufferSource();
      src.buffer = noise(c, 0.05);
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1400;
      const ng = c.createGain();
      ng.gain.value = 0.05;
      src.connect(hp).connect(ng).connect(master);
      src.start(t);
      src.stop(t + 0.05);
    } catch (err) {
      /* audio is a nicety, never a blocker */
    }
  }

  function whistle(dur = 0.4, freq = 2320, vol = 0.13) {
    const c = unlock();
    if (!c) return;
    try {
      const t = c.currentTime;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
      g.gain.setValueAtTime(vol, t + dur * 0.72);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      g.connect(master);
      for (const detune of [0, 11]) {
        const o = c.createOscillator();
        o.type = 'sine';
        o.frequency.value = freq + detune;
        const lfo = c.createOscillator();
        const lg = c.createGain();
        lfo.frequency.value = 21 + detune * 0.4;
        lg.gain.value = 70;
        lfo.connect(lg).connect(o.frequency);
        o.connect(g);
        o.start(t);
        o.stop(t + dur + 0.05);
        lfo.start(t);
        lfo.stop(t + dur + 0.05);
      }
      const src = c.createBufferSource();
      src.buffer = noise(c, dur);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq;
      bp.Q.value = 8;
      const ng = c.createGain();
      ng.gain.value = 0.035;
      src.connect(bp).connect(ng).connect(master);
      src.start(t);
      src.stop(t + dur);
    } catch (err) {
      /* ignore */
    }
  }

  function cheer(dur = 1.8, vol = 0.3) {
    const c = unlock();
    if (!c) return;
    try {
      const t = c.currentTime;
      const src = c.createBufferSource();
      src.buffer = noise(c, dur);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(700, t);
      bp.frequency.linearRampToValueAtTime(1250, t + dur * 0.4);
      bp.Q.value = 0.6;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.14);
      g.gain.setValueAtTime(vol, t + dur * 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(bp).connect(g).connect(master);
      src.start(t);
      src.stop(t + dur);
      // a scatter of claps
      for (let i = 0; i < 5; i += 1) {
        const when = t + 0.15 + rand() * dur * 0.7;
        const clap = c.createBufferSource();
        clap.buffer = noise(c, 0.06);
        const cf = c.createBiquadFilter();
        cf.type = 'bandpass';
        cf.frequency.value = 1800 + rand() * 1200;
        cf.Q.value = 2;
        const cg = c.createGain();
        cg.gain.setValueAtTime(0.07, when);
        cg.gain.exponentialRampToValueAtTime(0.0001, when + 0.06);
        clap.connect(cf).connect(cg).connect(master);
        clap.start(when);
        clap.stop(when + 0.07);
      }
    } catch (err) {
      /* ignore */
    }
  }

  return {
    unlock,
    kick: () => thump(0.42, 175, 0.1),
    save: () => thump(0.28, 240, 0.08),
    whistle: (d, f) => whistle(d, f),
    cheer: (d, v) => cheer(d, v),
    goal: () => {
      cheer(1.9, 0.34);
      whistle(0.5, 2400, 0.12);
    },
    fulltime: () => {
      whistle(0.7, 2150, 0.15);
      cheer(2.2, 0.24);
    },
  };
}

// ---------------------------------------------------------------- events

function drainEvents() {
  if (world.events.length === 0) return;
  for (const e of world.events) {
    if (e === 'kick' || e === 'pass') audio.kick();
    else if (e === 'whistle') audio.whistle(0.36, 2300);
    else if (e === 'whistleShort') audio.whistle(0.15, 1980);
    else if (e === 'goal') audio.goal();
    else if (e === 'fulltime') audio.fulltime();
    else if (e === 'save') audio.save();
    else if (e === 'net') audio.kick();
  }
  world.events.length = 0;
}

function startNewMatch() {
  audio.unlock();
  paused = false;
  pendingKick = false;
  acc = 0;
  beginMatch(world);
}

function handleMeta(inp) {
  const menu = world.phase === 'title' || world.phase === 'fulltime';
  if (inp.pause && world.phase === 'playing') {
    paused = !paused;
    audio.unlock();
  }
  if (menu && (inp.start || inp.click)) {
    startNewMatch();
    return;
  }
  if (paused && inp.click) {
    paused = false;
    pendingKick = false;
    return;
  }
  if (inp.kick && world.phase === 'playing') audio.unlock();
}

function paint() {
  renderer.draw(world, { pointer: input.pointer, paused, time: uiTime });
}

// ---------------------------------------------------------------- shot mode

if (shot) {
  paused = false;
  stageShot(world, shot, seed);
  const shotTime = shot === 'end' ? 3.4 : 2.0;
  const paintShot = () => renderer.draw(world, { pointer: { x: 0, y: 0, inside: false }, paused: false, time: shotTime });
  paintShot();
  window.__shotPainted = true;
  requestAnimationFrame(() => {
    paintShot();
    requestAnimationFrame(() => {
      paintShot();
      window.__shotReady = true;
    });
  });
} else {
  window.addEventListener('pointerdown', () => audio.unlock(), { passive: true });
  window.addEventListener('keydown', () => audio.unlock());

  const frame = (ts) => {
    if (!lastTs) lastTs = ts;
    let dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    dt = Math.min(dt, 0.12);
    uiTime += dt;

    const inp = input.take();
    if (inp.kick) pendingKick = true;
    handleMeta(inp);

    if (!paused && world.phase === 'playing') {
      acc += dt;
      let guard = 0;
      while (acc >= CFG.tick && guard < 8) {
        step(world, CFG.tick, {
          axis: inp.axis,
          aim: inp.aim,
          aimActive: inp.pointerInside,
          kick: pendingKick,
        });
        pendingKick = false;
        acc -= CFG.tick;
        guard += 1;
      }
      if (guard >= 8) acc = 0;
    } else {
      acc = 0;
      pendingKick = false;
    }

    drainEvents();
    paint();
    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

// A visible error strip only if something actually breaks (helps a headless run too).
const errBox = document.getElementById('err');
if (errBox) {
  window.addEventListener('error', (event) => {
    errBox.style.display = 'block';
    errBox.textContent = `harbour lights derby: ${event.message}`;
  });
}

// Small debug handle: useful for automated play-testing, ignored by the game itself.
window.__hld = { world, renderer, input, audio, seed, shot, step, beginMatch };
