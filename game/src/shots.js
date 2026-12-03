// The staged scenes behind ?shot=start|play|duel|end. Each one drives the real
// race forward from a fresh grid for a fixed stretch, steered by the same
// autopilot the computer drivers use, so the frame is what a real race looks
// like — and the same seed always stages the same frame.

import { TICK } from './config.js';
import { VIEW_RACE, VIEW_RESULTS, VIEW_TITLE } from './render.js';

const TITLE_SECONDS = 8;
const RACE_SECONDS = 30;
const DUEL_SECONDS = 12;
const FINISH_LIMIT = 600;

// Put `race` into the named scene (start, play, duel or end; anything else is
// start) and hand back the screen to paint over it.
export function stageScene(name, race) {
  race.reset();
  if (name !== 'play' && name !== 'duel' && name !== 'end') {
    // Title: let the four cars circulate as a demo behind the card.
    for (let i = 0; i < TITLE_SECONDS / TICK; i += 1) race.step(TICK, null, false, true);
    return { view: VIEW_TITLE, best: '' };
  }
  const seconds = name === 'play' ? RACE_SECONDS : name === 'duel' ? DUEL_SECONDS : FINISH_LIMIT;
  for (let i = 0; i < seconds / TICK; i += 1) {
    race.step(TICK, null, true, false);
    if (race.race.allDone) break;
  }
  if (name === 'end') return { view: VIEW_RESULTS, best: '' };
  return { view: VIEW_RACE, best: '' };
}
