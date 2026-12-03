// Boot, the fixed-tick loop, the screens, the sounds.
//
// The game has four screens — title, countdown, race, results — and one loop
// that steps the race at 60 Hz and paints whatever screen is showing. With
// `?shot=` in the address the game instead stages one screenshot scene from
// the real race, paints it once, and stops.

import { TICK, VIEW_W, VIEW_H } from './config.js';
import { makeRace } from './world.js';
import { drawRace, fmtPlace, fmtTime, VIEW_TITLE, VIEW_RACE, VIEW_RESULTS } from './render.js';
import { makeControls, PRESS_START, PRESS_PAUSE } from './input.js';
import { stageScene } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const controlsEl = document.getElementById('controls');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || (Math.random() * 1e9) | 0);
const race = makeRace(seed);
const controls = makeControls(canvas);

// A hook for automated playtests: the live race object, nothing more.
window.__race = race;

if (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) {
  controlsEl.hidden = false;
}

// --- sounds -----------------------------------------------------------------
// Small WebAudio beeps, made only after a gesture so the browser allows
// them. Silence is always an acceptable fallback.
let audio = null;
function beep(freq, dur, when = 0) {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') void audio.resume();
    const t = audio.currentTime + when;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  } catch {
    // No sound, no problem.
  }
}

// --- best result ------------------------------------------------------------
// Kept between visits, judged by place first and time second.
const BEST_KEY = 'sunset-grand-prix-best-v1';
function loadBest() {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) ?? 'null');
  } catch {
    return null;
  }
}
function saveBest(place, time) {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify({ place, time }));
  } catch {
    // Private mode or no storage: the race still counts.
  }
}
function bestLine(best) {
  return best ? `Best: ${fmtPlace(best.place)} \u2014 ${fmtTime(best.time)}` : '';
}

// --- screens ----------------------------------------------------------------
let view = VIEW_TITLE;
let best = loadBest();
let lastCount = -1;
let paused = false;
let finishAnnounced = false;

function announce(text) {
  statusEl.textContent = text;
}

function startRace() {
  race.reset();
  view = VIEW_RACE;
  lastCount = -1;
  finishAnnounced = false;
  paused = false;
  race.paused = false;
  announce('Race started. Three laps, four cars.');
}

function recordBest() {
  const me = race.player();
  if (me.finishTime === null) return;
  if (!best || me.place < best.place || (me.place === best.place && me.finishTime < best.time)) {
    best = { place: me.place, time: me.finishTime };
    saveBest(best.place, best.time);
    race.newBest = true;
  }
}

function handlePresses() {
  const presses = controls.takePresses();
  if (presses & PRESS_PAUSE) {
    if (view === VIEW_RACE || view === VIEW_RESULTS) {
      paused = !paused;
      race.paused = paused;
      announce(paused ? 'Paused. Press P to resume.' : 'Resumed.');
    }
  }
  if (presses & PRESS_START) {
    if (view === VIEW_TITLE) startRace();
    else if (view === VIEW_RESULTS && race.race.allDone) startRace();
  }
}

// R restarts the race at once, from any screen while racing.
window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyR' && !event.repeat && view !== VIEW_TITLE) startRace();
});

function tick() {
  if (view === VIEW_TITLE) {
    // The demo race circulates behind the card.
    race.step(TICK, null, false, true);
    return;
  }
  if (view === VIEW_RACE) {
    race.step(TICK, controls, race.race.playerFinished, false);
    if (race.phase === 'countdown') {
      const c = Math.ceil(race.countdown);
      if (c !== lastCount && c > 0) {
        lastCount = c;
        beep(440, 0.18);
      }
    } else if (lastCount !== 0) {
      lastCount = 0;
      beep(880, 0.5);
    }
    if (race.race.playerFinished && !finishAnnounced) {
      finishAnnounced = true;
      beep(660, 0.15);
      beep(880, 0.3, 0.16);
      view = VIEW_RESULTS;
      recordBest();
      announce(`Finished ${fmtPlace(race.player().place)}. Press Space to race again.`);
    }
    return;
  }
  if (view === VIEW_RESULTS && !race.race.allDone) {
    // Rivals still racing: their rows fill in live on the card.
    race.step(TICK, null, true, false);
  }
}

// Fit the 1280x720 scene into the window, letterboxed, at device pixels.
function sizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(window.innerWidth * dpr);
  const h = Math.round(window.innerHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const s = Math.min(w / VIEW_W, h / VIEW_H);
  ctx.setTransform(s, 0, 0, s, (w - VIEW_W * s) / 2, (h - VIEW_H * s) / 2);
}

// --- boot -------------------------------------------------------------------
if (params.has('shot')) {
  // One staged frame for the screenshots, then stop.
  const staged = stageScene(params.get('shot') ?? 'start', race);
  sizeCanvas();
  drawRace(ctx, race, staged.view, bestLine(best));
  announce('Sunset Grand Prix screenshot scene.');
} else {
  let last = performance.now();
  let acc = 0;
  announce('Sunset Grand Prix. Press Space or click to start.');
  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    handlePresses();
    if (!paused) {
      acc += dt;
      let guard = 0;
      while (acc >= TICK && guard < 8) {
        acc -= TICK;
        guard += 1;
        tick();
      }
      if (guard >= 8) acc = 0;
    }
    sizeCanvas();
    drawRace(ctx, race, view, bestLine(best));
  };
  requestAnimationFrame(frame);
}
