// Boot and the one loop: the controls are read every frame, the race moves in
// fixed 1/60 s ticks (several in a slow frame, none in a fast one), and the
// painter draws what is there. The game walks five screens: title, lights,
// race, paused and results.
//
// ?seed=N fixes the race. ?shot=start|play|duel|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_SLOT, LIGHTS, TICK, TOTAL_LAPS } from './config.js';
import { makeDice } from './random.js';
import { FLAG_DONE, FLAG_LAP, makeRace } from './world.js';
import { PRESS_PAUSE, PRESS_START, makeControls } from './input.js';
import { VIEW_LIGHTS, VIEW_PAUSED, VIEW_RACE, VIEW_RESULTS, VIEW_TITLE, makePainter } from './render.js';
import { stageScene } from './shots.js';

// The longest frame the loop catches up on; a longer stall (a hidden tab) is
// dropped, not replayed.
const LONGEST_FRAME = 0.25;

const PLACE_WORDS = ['1st', '2nd', '3rd', '4th'];

const query = new URLSearchParams(window.location.search);
const shot = query.get('shot');
const seedText = Number.parseInt(query.get('seed') ?? '', 10);
const seed = Number.isInteger(seedText) ? seedText : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const world = makeRace(makeDice(seed));
const painter = makePainter(canvas);

function loadBest() {
  try {
    return window.localStorage.getItem(BEST_SLOT) ?? '';
  } catch {
    return '';
  }
}

function storeBest(value) {
  try {
    window.localStorage.setItem(BEST_SLOT, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

// Small beeps from the Web Audio API: no audio files, nothing fetched.
let audioCtx = null;
function beep(freq, delay, length) {
  try {
    if (audioCtx === null) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = freq;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    const start = audioCtx.currentTime + delay;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.start(start);
    osc.stop(start + length + 0.05);
  } catch {
    // No audio on this browser: the race goes on silently.
  }
}

function runScene(name) {
  const scene = stageScene(name, world);
  let painted = 0;
  function paint() {
    painter.draw(world.race, scene.view, scene.best, {});
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const controls = makeControls(canvas);
  let view = VIEW_TITLE;
  let resumeView = VIEW_RACE;
  let best = loadBest();
  let owed = 0;
  let last = performance.now();
  let lightsLeft = LIGHTS;
  let lastLight = LIGHTS + 1;

  // Screen readers (and anyone watching the page's text) hear the screen
  // changes and each lap.
  function announce(message) {
    document.getElementById('controls').hidden = view !== VIEW_RACE;
    statusLine.textContent = message;
  }

  function beginRace() {
    world.reset();
    owed = 0;
    lightsLeft = LIGHTS;
    lastLight = LIGHTS + 1;
    view = VIEW_LIGHTS;
    announce('Get ready. 3, 2, 1, go.');
  }

  function finishRace() {
    view = VIEW_RESULTS;
    const player = world.race.player;
    const result = `${PLACE_WORDS[player.place - 1]} place · ${player.doneAt.toFixed(2)}s`;
    const previous = /^(\d+)(?:st|nd|rd|th) place · (\d+(?:\.\d+)?)s$/.exec(best);
    if (!previous || player.place < Number(previous[1]) ||
        (player.place === Number(previous[1]) && Number(player.doneAt.toFixed(2)) < Number(previous[2]))) {
      best = result;
      storeBest(best);
    }
    beep(523, 0, 0.16);
    beep(659, 0.16, 0.16);
    beep(784, 0.32, 0.3);
    announce(`Finished ${PLACE_WORDS[player.place - 1]} in ${player.doneAt.toFixed(2)} seconds.`);
  }

  function pauseRace() {
    resumeView = view;
    view = VIEW_PAUSED;
    owed = 0;
    controls.release();
    announce('Paused.');
  }

  function handlePresses() {
    const presses = controls.takePresses();
    if (presses & PRESS_START && (view === VIEW_TITLE || view === VIEW_RESULTS)) {
      beginRace();
    } else if (presses & PRESS_PAUSE && (view === VIEW_RACE || view === VIEW_LIGHTS)) {
      pauseRace();
    } else if (presses & (PRESS_PAUSE | PRESS_START) && view === VIEW_PAUSED) {
      view = resumeView;
      owed = 0;
      controls.release();
      announce(view === VIEW_LIGHTS ? 'Get ready.' : 'Racing.');
    }
  }

  function tick() {
    if (view === VIEW_TITLE) {
      world.step(TICK, null, false, true);
      return;
    }
    if (view === VIEW_LIGHTS) {
      const count = Math.ceil(lightsLeft);
      if (count !== lastLight) {
        lastLight = count;
        beep(440, 0, 0.12);
      }
      lightsLeft -= TICK;
      if (lightsLeft < TICK / 2) {
        view = VIEW_RACE;
        beep(880, 0, 0.2);
        announce('Go!');
      }
      return;
    }
    if (view === VIEW_RESULTS) {
      world.step(TICK, null, true, false);
      return;
    }
    const drive = { steer: controls.steer(), throttle: controls.pedal() };
    const flags = world.step(TICK, drive, true, false);
    if (flags & FLAG_LAP) announce(`Lap ${world.race.player.lap} of ${TOTAL_LAPS}.`);
    if (flags & FLAG_DONE) finishRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    owed += Math.min((now - last) / 1000, LONGEST_FRAME);
    last = now;
    handlePresses();
    if (document.hidden || view === VIEW_PAUSED || (view === VIEW_RESULTS && world.race.allDone)) {
      owed = 0;
    }
    while (owed >= TICK) {
      tick();
      owed -= TICK;
    }
    const extra = view === VIEW_LIGHTS ? { count: Math.max(0, Math.ceil(lightsLeft)) } : {};
    painter.draw(world.race, view, best, extra);
  }

  // Leaving the tab pauses a running race rather than letting rivals drive unseen.
  document.addEventListener('visibilitychange', () => {
    owed = 0;
    last = performance.now();
    if (document.hidden && (view === VIEW_RACE || view === VIEW_LIGHTS)) pauseRace();
  });

  announce('Sunset Grand Prix. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runScene(shot);
else runGame();
