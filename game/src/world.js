// The race itself: handling, computer rivals, laps, places and clocks.
//
// A car is a point with a heading and a speed. Each tick it steers, speeds
// up or slows down, moves, and is then asked where it is on the loop: too
// far sideways and the grass drags it, further still and the wall slides it
// back along the loop instead of ever letting it stick. Laps are counted
// from distance travelled along the loop, so a shortcut across the grass
// never counts and a spin never loses a lap.

import {
  TICK, LAPS, DRIVERS, GRID, TRACK_HALF, KERB, RUNOFF, CAR_RADIUS,
  TOP_SPEED, GRASS_TOP, ACCEL, BRAKE, REVERSE_TOP, STEER_RATE,
  DRAG, GRASS_DRAG, AI_LOOKAHEAD_MIN, AI_LOOKAHEAD_MAX, AI_PACE_MIN,
  AI_PACE_MAX, RUBBER_BAND, RUBBER_RANGE,
} from './config.js';
import { makeTrack } from './track.js';
import { makeDice } from './random.js';

const COUNTDOWN = 3; // seconds of lights before GO

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function makeRace(seed) {
  const track = makeTrack();
  const dice = makeDice(seed);

  // Roll each rival's personality once, from the race seed: how far ahead
  // on the loop it aims, and how close to flat-out it drives. The same seed
  // always races the same way.
  const minds = DRIVERS.map((driver) => ({
    lookahead: AI_LOOKAHEAD_MIN + dice() * (AI_LOOKAHEAD_MAX - AI_LOOKAHEAD_MIN),
    pace: AI_PACE_MIN + dice() * (AI_PACE_MAX - AI_PACE_MIN),
    wobble: dice() * Math.PI * 2,
  }));

  // The public timing state: the clock, who has finished, and in what
  // order. The staged screenshots read `allDone` off this object.
  const race = {
    time: 0,
    allDone: false,
    results: [],
    playerFinished: false,
    bestLap: null,
  };

  const cars = [];
  let aiCount = 0;
  for (let i = 0; i < DRIVERS.length; i += 1) cars.push(makeCar(DRIVERS[i], i));

  function makeCar(driver, i) {
    // Rivals take the front slots, the player the last one.
    const slot = driver.player ? GRID[GRID.length - 1] : GRID[aiCount];
    if (!driver.player) aiCount += 1;
    const spot = track.pointAt(-slot.back);
    const nx = -Math.sin(spot.angle);
    const ny = Math.cos(spot.angle);
    const mind = minds[i];
    return {
      driver,
      x: spot.x + nx * slot.side,
      y: spot.y + ny * slot.side,
      heading: spot.angle,
      speed: 0,
      progress: -slot.back,
      prevAlong: (spot.along + track.length) % track.length,
      lap: 0,
      lapStart: 0,
      lapTimes: [],
      bestLap: null,
      finished: false,
      finishTime: null,
      place: i + 1,
      onGrass: false,
      scraping: false,
      lastIndex: spot.index,
      // The hero car takes the longest lookahead as well as full pace: it
      // reads the corner earliest and holds the smoothest line. (It also
      // dodges a quirk of the seeded dice, whose first roll off a small
      // seed lands near zero — a rival drawn from that roll would always
      // be the worst cornering car on the grid.)
      lookahead: driver.player ? AI_LOOKAHEAD_MAX : mind.lookahead,
      // The player's autopilot — used for the staged screenshots and for a
      // finished car still circulating — always runs at full pace, so the
      // hero car is never the slowest thing on the grid.
      pace: driver.player ? 1.0 : mind.pace,
      wobble: mind.wobble,
    };
  }

  function reset() {
    aiCount = 0;
    for (let i = 0; i < cars.length; i += 1) {
      cars[i] = makeCar(DRIVERS[i], i);
    }
    race.time = 0;
    race.allDone = false;
    race.results = [];
    race.playerFinished = false;
    race.bestLap = null;
    api.phase = 'countdown';
    api.countdown = COUNTDOWN;
    api.paused = false;
    api.newBest = false;
  }

  // Rank the field: finished cars first, in the order they crossed the
  // line, then the rest by distance travelled along the loop.
  function positions() {
    const ranked = [...cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    ranked.forEach((car, i) => { car.place = i + 1; });
    return ranked;
  }

  function player() {
    return cars[0];
  }

  // One physics tick. `controls` is the keyboard/touch state, or null when
  // nobody is driving. `autoPlayer` steers the player's car with the same
  // brain the rivals use — for the staged screenshots, and for a car that
  // has finished while the rest of the field is still racing. `demo` runs
  // the whole field as a circulating demo behind the title card: no clock,
  // no laps, no finish.
  function step(dt, controls, autoPlayer, demo) {
    if (demo) {
      for (const car of cars) {
        driveAi(car, dt, cars[0].progress);
        if (car.progress >= track.length) {
          car.progress -= track.length;
          car.prevAlong = (car.prevAlong + track.length) % track.length;
        }
      }
      collide();
      positions();
      return;
    }

    if (api.phase === 'countdown') {
      api.countdown -= dt;
      if (api.countdown <= 0) {
        api.phase = 'racing';
        api.countdown = 0;
      }
      return;
    }
    if (api.phase === 'done') return;

    race.time += dt;
    for (const car of cars) {
      if (car.finished) {
        driveAi(car, dt, cars[0].progress);
      } else if (car.driver.player && !autoPlayer) {
        drivePlayer(car, controls, dt);
      } else {
        driveAi(car, dt, cars[0].progress);
      }
      bookLap(car, dt);
    }
    collide();
    positions();

    if (cars.every((car) => car.finished)) {
      api.phase = 'done';
      race.allDone = true;
    }
  }

  // The human: steering that bites harder the faster the car goes, gas,
  // brake, and reverse when already stopped or rolling backwards.
  function drivePlayer(car, controls, dt) {
    if (!controls) {
      driveAi(car, dt, car.progress);
      return;
    }
    applyDrive(car, controls.steer(), controls.pedal(), dt);
  }

  // A rival: aim at a point a little way ahead on the loop, brake for the
  // bend it can see coming, and stretch or ease off so the pack stays
  // within shouting distance of the player.
  function driveAi(car, dt, refProgress) {
    const wobble = 1 + 0.07 * Math.sin(race.time * 0.7 + car.wobble);
    const aim = track.pointAt(car.progress + car.lookahead * wobble);
    const want = Math.atan2(aim.y - car.y, aim.x - car.x);
    const steer = clamp(wrapAngle(want - car.heading) * 2.2, -1, 1);

    const bend = Math.abs(track.turnAhead(car.lastIndex, 12));
    const corner = clamp(1 - bend * 0.85, 0.52, 1);
    let target = TOP_SPEED * car.pace * corner;
    const gap = refProgress - car.progress;
    if (gap > RUBBER_RANGE) target *= 1 + RUBBER_BAND;
    else if (gap < -RUBBER_RANGE) target *= 1 - RUBBER_BAND;

    let pedal = 0;
    if (car.speed < target) pedal = 1;
    else if (car.speed > target + 25) pedal = -1;
    applyDrive(car, steer, pedal, dt);
  }

  // Steering, pedals and the loop itself, shared by the human and the
  // rivals so nobody gets physics the other cannot have.
  function applyDrive(car, steer, pedal, dt) {
    const bite = clamp(Math.abs(car.speed) / 120, 0.12, 1);
    car.heading += steer * STEER_RATE * bite * dt * (car.speed >= 0 ? 1 : -1);

    const top = car.onGrass ? GRASS_TOP : TOP_SPEED;
    if (pedal > 0) {
      car.speed += (car.speed < 0 ? BRAKE : ACCEL) * dt;
    } else if (pedal < 0) {
      car.speed -= (car.speed > 0 ? BRAKE : ACCEL * 0.6) * dt;
    } else {
      car.speed -= car.speed * DRAG * dt;
    }
    if (car.onGrass) car.speed -= car.speed * GRASS_DRAG * dt;
    if (car.speed > top) car.speed += (top - car.speed) * Math.min(1, 2.5 * dt);
    if (car.speed < -REVERSE_TOP) car.speed = -REVERSE_TOP;

    car.x += Math.cos(car.heading) * car.speed * dt;
    car.y += Math.sin(car.heading) * car.speed * dt;

    // Where the car is on the loop, and what the loop does about it.
    const near = track.nearest(car.x, car.y, car.lastIndex);
    car.lastIndex = near.index;
    const wall = TRACK_HALF + KERB + RUNOFF - CAR_RADIUS;
    car.onGrass = Math.abs(near.lateral) > TRACK_HALF + KERB - 4;
    car.scraping = Math.abs(near.lateral) > wall - 2;
    if (Math.abs(near.lateral) > wall) {
      // Pin the car to the wall and throw away the part of its velocity
      // that points into it, so it slides along instead of sticking.
      const side = Math.sign(near.lateral);
      car.x = near.px + -Math.sin(near.angle) * side * wall;
      car.y = near.py + Math.cos(near.angle) * side * wall;
      const alongSpeed = car.speed * Math.cos(car.heading - near.angle);
      car.heading = near.angle + (alongSpeed < 0 ? Math.PI : 0);
      car.speed = alongSpeed * (1 - 0.35 * dt);
    }

    // Distance travelled along the loop, unwrapped across the line, and
    // kept on the car so the lap booker can place a crossing inside a tick.
    let delta = near.along - car.prevAlong;
    if (delta < -track.length / 2) delta += track.length;
    else if (delta > track.length / 2) delta -= track.length;
    car.progress += delta;
    car._delta = delta;
    car.prevAlong = near.along;
  }

  // Car-to-car bumps: push the pair apart and take a little speed off both.
  function collide() {
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = CAR_RADIUS * 2;
        if (dist >= min || dist < 0.01) continue;
        const push = (min - dist) / 2;
        const ux = dx / dist;
        const uy = dy / dist;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        a.speed *= 0.985;
        b.speed *= 0.985;
      }
    }
  }

  // Laps and the finish, from forward crossings of the line only: reversing
  // back over it never counts, and a crossing mid-tick is timed by the
  // fraction of the tick it took, so close finishes are decided fairly.
  // The first crossing starts lap 1's clock; each later crossing closes a
  // lap, and the crossing past the third lap is the finish.
  function bookLap(car, dt) {
    if (car.finished) return;
    const lapNow = Math.floor(car.progress / track.length) + 1;
    if (lapNow <= car.lap) return;
    const boundary = (lapNow - 1) * track.length;
    const before = car.progress - (car._delta || 0);
    const frac = car.progress > before
      ? clamp((boundary - before) / (car.progress - before), 0, 1)
      : 1;
    const crossTime = race.time - dt + frac * dt;
    if (lapNow === 1) {
      car.lapStart = crossTime;
      car.lap = 1;
      return;
    }
    const lapTime = crossTime - car.lapStart;
    car.lapTimes.push(lapTime);
    if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lapStart = crossTime;
    car.lap = lapNow;
    if (lapNow > LAPS) {
      car.finished = true;
      car.finishTime = crossTime;
      race.results.push({ driver: car.driver, time: crossTime });
      if (car.driver.player) race.playerFinished = true;
      if (race.bestLap === null || car.bestLap < race.bestLap) race.bestLap = car.bestLap;
    }
  }

  const api = {
    track,
    cars,
    race,
    phase: 'countdown',
    countdown: COUNTDOWN,
    paused: false,
    newBest: false,
    reset,
    step,
    positions,
    player,
  };
  return api;
}
