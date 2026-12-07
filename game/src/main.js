// Entry point: seed the world, wire input, run a fixed 60 Hz simulation, and
// synthesise the small WebAudio sound set on first user gesture.

import { World } from './world.js';
import { Input } from './input.js';
import { render } from './render.js';
import { applyShot, shotFromQuery } from './shots.js';
import { seedFromQuery } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
const world = new World(seedFromQuery(location.search));
applyShot(world, shotFromQuery(location.search));

// ---------------------------------------------------------------------------
// Audio: generated bleeps only. No files, no network.
// ---------------------------------------------------------------------------

let audioCtx = null;
let master = null;
let noiseBuffer = null;

function ensureAudio() {
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
      master = audioCtx.createGain();
      master.gain.value = 0.6;
      master.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch {
    return null;
  }
  return audioCtx;
}

function tone(freq, to, duration, type, volume, delay = 0) {
  const ac = ensureAudio();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freq), t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + duration);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), t0 + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + duration + 0.03);
}

function makeNoise(seconds = 1.6) {
  const ac = ensureAudio();
  if (!ac) return null;
  if (!noiseBuffer) {
    const length = Math.floor(ac.sampleRate * seconds);
    noiseBuffer = ac.createBuffer(1, length, ac.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

function noise(duration, volume, filterHz, delay = 0) {
  const ac = ensureAudio();
  const buf = makeNoise();
  if (!ac || !buf) return;
  const t0 = ac.currentTime + delay;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterHz;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start(t0);
  src.stop(t0 + duration + 0.02);
}

function crowdCheer() {
  const ac = ensureAudio();
  const buf = makeNoise(2.2);
  if (!ac || !buf) return;
  const t0 = ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const band = ac.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.setValueAtTime(620, t0);
  band.frequency.linearRampToValueAtTime(980, t0 + 0.8);
  band.Q.value = 0.55;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(0.22, t0 + 0.18);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.55);
  src.connect(band);
  band.connect(gain);
  gain.connect(master);
  src.start(t0);
  src.stop(t0 + 1.6);
}

function whistle(long = false) {
  const ac = ensureAudio();
  if (!ac) return;
  const t0 = ac.currentTime;
  const dur = long ? 0.72 : 0.26;
  const osc = ac.createOscillator();
  const lfo = ac.createOscillator();
  const lfoGain = ac.createGain();
  const gain = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(long ? 1770 : 2050, t0);
  lfo.type = 'sine';
  lfo.frequency.value = 14;
  lfoGain.gain.value = long ? 110 : 65;
  lfo.connect(lfoGain);
  lfoGain.connect(osc.frequency);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(0.075, t0 + 0.02);
  gain.gain.setValueAtTime(0.075, t0 + dur * 0.55);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  lfo.start(t0);
  osc.stop(t0 + dur + 0.03);
  lfo.stop(t0 + dur + 0.03);
}

function playEvent(e) {
  if (e.type === 'kick') {
    if (e.kind === 'shot') {
      tone(170, 52, 0.11, 'triangle', 0.18);
      noise(0.07, 0.12, 1500);
    } else if (e.kind === 'pass') {
      tone(330, 210, 0.055, 'square', 0.045);
      noise(0.04, 0.045, 1000);
    } else {
      tone(240, 140, 0.07, 'triangle', 0.075);
    }
  } else if (e.type === 'post') {
    tone(980, 740, 0.09, 'triangle', 0.08);
    tone(1480, 1200, 0.06, 'sine', 0.04, 0.008);
  } else if (e.type === 'goal') {
    crowdCheer();
    tone(392, 392, 0.12, 'triangle', 0.1);
    tone(523, 523, 0.12, 'triangle', 0.11, 0.12);
    tone(659, 659, 0.22, 'triangle', 0.12, 0.24);
    tone(784, 784, 0.34, 'triangle', 0.11, 0.37);
  } else if (e.type === 'whistle') {
    whistle(e.kind === 'fulltime');
  }
}

// ---------------------------------------------------------------------------
// Input / state transitions
// ---------------------------------------------------------------------------

const input = new Input(canvas, ensureAudio);

function tick(dt) {
  if (world.phase === 'title') {
    if (input.take('Enter', 'NumpadEnter')) world.startMatch();
  } else if (world.phase === 'end') {
    if (input.take('KeyR')) world.startMatch();
    else if (input.take('Enter', 'NumpadEnter')) world.showTitle();
  } else if (world.phase === 'paused') {
    if (input.take('Escape', 'KeyP')) world.resume();
    else if (input.take('KeyR')) world.startMatch();
  } else if (world.phase === 'playing') {
    if (input.take('Escape', 'KeyP')) world.pause();
    else if (input.take('KeyR')) world.startMatch();
  }

  world.update(dt, input);
  for (const event of world.drainEvents()) playEvent(event);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && world.phase === 'playing') world.pause();
});

// ---------------------------------------------------------------------------
// Fixed-step loop
// ---------------------------------------------------------------------------

const STEP = 1 / 60;
let last = performance.now();
let accumulator = 0;

function frame(now) {
  const elapsed = Math.min(0.12, Math.max(0, (now - last) / 1000));
  last = now;
  accumulator += elapsed;
  let steps = 0;
  while (accumulator >= STEP && steps < 6) {
    tick(STEP);
    accumulator -= STEP;
    steps += 1;
  }
  if (steps === 6) accumulator = 0;

  render(ctx, world, input);
  input.endFrame();
  requestAnimationFrame(frame);
}

render(ctx, world, input);
requestAnimationFrame(frame);

// Keep the tab title honest about the match state, and expose a tiny read-only
// debug snapshot for the headless screenshot checks.
const baseTitle = document.title;
setInterval(() => {
  const suffix = world.phase === 'playing'
    ? `${world.score.home}–${world.score.away} ${Math.ceil(world.clock)}s`
    : world.phase === 'end'
      ? `FT ${world.score.home}–${world.score.away}`
      : world.phase === 'paused'
        ? 'Paused'
        : 'Title';
  document.title = `${baseTitle} · ${suffix}`;
}, 500);

window.__solar = {
  get time() { return world.time; },
  get phase() { return world.phase; },
  get score() { return { ...world.score }; },
  get clock() { return world.clock; },
  get controlled() { return world.controlledId; },
  get players() { return world.players.length; },
  get ball() { return { x: Math.round(world.ball.x), y: Math.round(world.ball.y) }; },
  get canvas() { return { w: canvas.width, h: canvas.height }; },
};
