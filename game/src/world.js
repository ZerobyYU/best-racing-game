// The race with no pixels in it: four cars, arcade handling, three computer
// rivals, laps, live places and clocks. One call to advance() moves everything
// a single fixed tick and reports what happened as flags, so the caller can
// ring a bell or flip a screen without this file knowing screens exist.

import { DRIVERS, GRID_OFFSET, HANDLING, TOTAL_LAPS } from './config.js';
import { LOOP, closestSample, sampleHeading } from './track.js';

export const FLAG_LAP = 1;
export const FLAG_DONE = 2;

// The start line runs through sample 0; a car's signed distance from it tells
// which side of the line it is on, which is how a lap is spotted.
const lineAngle = sampleHeading(0);
const lineX = Math.cos(lineAngle);
const lineY = Math.sin(lineAngle);

function lineSide(x, y) {
  return (x - LOOP.points[0][0]) * lineX + (y - LOOP.points[0][1]) * lineY;
}

const TOUCH_RADIUS = 18;

function wrapAngle(d) {
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function clampTo(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

export function makeRace(dice) {
  const cars = DRIVERS.map((driver) => ({
    driver,
    // Each rival picks its own look-ahead: how far into a corner it aims.
    aim: driver.robot ? 8 + Math.floor(dice() * 5) : 10,
    beforeLine: 0,
    x: 0,
    y: 0,
    heading: 0,
    speed: 0,
    sample: 0,
    unwound: 0,
    progress: 0,
    lap: 1,
    lapBegan: 0,
    lapLog: [],
    quickestLap: 0,
    done: false,
    doneAt: 0,
    doneSpeed: 0,
    place: 1,
    offRoad: false,
    steerSeen: 0,
  }));
  const race = { cars, clock: 0, allDone: false, player: cars[0] };

  function gridUp() {
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      const row = Math.floor(i / 2);
      const side = i % 2 === 0 ? -1 : 1;
      const sample = (((LOOP.count - GRID_OFFSET - row * 4) % LOOP.count) + LOOP.count) % LOOP.count;
      const spot = LOOP.points[sample];
      const heading = sampleHeading(sample);
      const nx = Math.cos(heading + Math.PI / 2);
      const ny = Math.sin(heading + Math.PI / 2);
      car.x = spot[0] + nx * side * 26;
      car.y = spot[1] + ny * side * 26;
      car.heading = heading;
      car.speed = 0;
      car.sample = sample;
      car.unwound = sample - LOOP.count;
      car.progress = car.unwound * LOOP.step;
      car.steerSeen = 0;
      car.lap = 1;
      car.lapBegan = 0;
      car.lapLog = [];
      car.quickestLap = 0;
      car.done = false;
      car.doneAt = 0;
      car.doneSpeed = 0;
      car.place = i + 1;
      car.offRoad = false;
    }
    race.clock = 0;
    race.allDone = false;
  }

  // How much the road turns over the next dozen samples.
  function bendAhead(sample) {
    return Math.abs(wrapAngle(sampleHeading((sample + 12) % LOOP.count) - sampleHeading(sample)));
  }

  // One rival's steering and pedal for this tick.
  function robotDrive(car, playerProgress) {
    const aimAt = LOOP.points[(car.sample + car.aim) % LOOP.count];
    const wanted = Math.atan2(aimAt[1] - car.y, aimAt[0] - car.x);
    const error = wrapAngle(wanted - car.heading);
    const steer = clampTo(error * 2.4, -1, 1);
    let cruise = HANDLING.topSpeed * car.driver.pace;
    const bend = bendAhead(car.sample);
    if (bend > 0.45) cruise *= 0.62;
    else if (bend > 0.25) cruise *= 0.82;
    // Rubber-banding: a rival far ahead eases off, one left behind pushes on,
    // so the pack never strings out across the whole lap.
    if (playerProgress !== null) {
      const gap = car.progress - playerProgress;
      if (gap > 220) cruise *= 0.94;
      else if (gap < -220) cruise *= 1.05;
    }
    let pedal = 1;
    if (Math.abs(error) > 0.6) pedal = 0.3;
    else if (car.speed > cruise) pedal = 0;
    return { steer, throttle: pedal };
  }

  function moveCar(car, drive, dt) {
    const ceiling = car.offRoad ? HANDLING.offroadSpeed : HANDLING.topSpeed;
    const coast = car.offRoad ? HANDLING.grassCoast : HANDLING.coast;

    if (drive.throttle > 0) car.speed += HANDLING.throttle * drive.throttle * dt;
    else if (drive.throttle < 0) {
      if (car.speed > 5) car.speed -= HANDLING.braking * dt;
      else car.speed -= HANDLING.throttle * 0.7 * dt;
    }
    car.speed -= car.speed * coast * dt;
    car.speed = clampTo(car.speed, -HANDLING.reverseTop, ceiling);

    const bite = clampTo(Math.abs(car.speed) / HANDLING.topSpeed, 0.3, 1);
    car.heading += drive.steer * HANDLING.steerRate * bite * dt * (car.speed >= 0 ? 1 : -1);
    car.steerSeen = drive.steer;

    car.x += Math.cos(car.heading) * car.speed * dt;
    car.y += Math.sin(car.heading) * car.speed * dt;

    // The run-off: past the kerb a car slides along the edge instead of
    // sticking to it. The part of its motion pointing out of the track is
    // thrown away; the part along the road is kept, with a small scrape cost.
    const after = closestSample(car.x, car.y);
    const edge = LOOP.half + 30;
    if (after.distance > edge) {
      const p = LOOP.points[after.index];
      let nx = car.x - p[0];
      let ny = car.y - p[1];
      const d = Math.hypot(nx, ny) || 1;
      nx /= d;
      ny /= d;
      car.x = p[0] + nx * edge;
      car.y = p[1] + ny * edge;
      const vx = Math.cos(car.heading) * car.speed;
      const vy = Math.sin(car.heading) * car.speed;
      const outward = vx * nx + vy * ny;
      if (outward > 0) {
        const sx = vx - outward * nx;
        const sy = vy - outward * ny;
        const along = Math.hypot(sx, sy);
        car.speed = (sx * Math.cos(car.heading) + sy * Math.sin(car.heading)) * 0.92;
        if (car.speed > 0 && along > 1) {
          let slide = Math.atan2(sy, sx);
          // The wall guides a car forward along the race direction, never back.
          const tangent = sampleHeading(after.index);
          if (Math.abs(wrapAngle(slide - tangent)) > Math.PI / 2) slide = tangent;
          car.heading = slide;
        }
      } else {
        car.speed *= 0.92;
      }
    }
  }

  // After bumping, re-measure each car: nearest sample, laps unwound, and the
  // projection inside the sample that separates close live places.
  function measure(car) {
    const near = closestSample(car.x, car.y);
    const next = near.index;
    car.offRoad = near.distance > LOOP.half;
    let shift = next - car.sample;
    if (shift > LOOP.count / 2) shift -= LOOP.count;
    if (shift < -LOOP.count / 2) shift += LOOP.count;
    car.sample = next;
    car.unwound += shift;
    const spot = LOOP.points[next];
    const heading = sampleHeading(next);
    const along = (car.x - spot[0]) * Math.cos(heading) + (car.y - spot[1]) * Math.sin(heading);
    car.progress = car.unwound * LOOP.step + along;
  }

  function shoveCars() {
    for (let i = 0; i < cars.length; i += 1) {
      for (let k = i + 1; k < cars.length; k += 1) {
        const a = cars[i];
        const b = cars[k];
        if (a.done || b.done) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const minGap = TOUCH_RADIUS * 2;
        if (d < minGap) {
          const push = (minGap - d) / 2;
          const nx = d > 0 ? dx / d : -Math.sin(a.heading);
          const ny = d > 0 ? dy / d : Math.cos(a.heading);
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          a.speed *= 0.985;
          b.speed *= 0.985;
        }
      }
    }
  }

  function placeCars() {
    const order = [...cars].sort((a, b) => {
      if (a.done && b.done) return a.doneAt - b.doneAt;
      if (a.done) return -1;
      if (b.done) return 1;
      return b.progress - a.progress;
    });
    for (let i = 0; i < order.length; i += 1) order[i].place = i + 1;
  }

  function crossLine(car, dt) {
    // Only the next whole lap counts. The segment travelled this tick is cut
    // against the painted line, so close finishes get distinct timestamps.
    if (car.done || Math.abs(car.unwound - car.lap * LOOP.count) > 3) return 0;
    const before = car.beforeLine;
    const after = lineSide(car.x, car.y);
    if (before >= 0 || after < 0) return 0;
    const crossing = race.clock - dt + dt * (-before / (after - before));
    const lapTime = crossing - car.lapBegan;
    car.lapLog.push(lapTime);
    if (car.quickestLap === 0 || lapTime < car.quickestLap) car.quickestLap = lapTime;
    if (car.lap === TOTAL_LAPS) {
      car.done = true;
      car.doneAt = crossing;
      car.doneSpeed = car.speed;
      return car === race.player ? FLAG_DONE : 0;
    }
    car.lap += 1;
    car.lapBegan = crossing;
    return car === race.player ? FLAG_LAP : 0;
  }

  // One fixed tick. `playerDrive` steers the player's car (null hands it to
  // the autopilot, as the screenshot scenes do). With `racing` off the clock
  // stands still and the cars circulate as a demo; with `demo` on every car
  // is autopiloted, as on the title screen.
  function advance(dt, playerDrive, racing, demo) {
    if (racing && race.allDone) return 0;
    let flags = 0;
    if (racing) race.clock += dt;
    const playerProgress = demo || race.player.done ? null : race.player.progress;
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      car.beforeLine = lineSide(car.x, car.y);
      const drive = car.driver.robot || demo || car.done
        ? robotDrive(car, playerProgress)
        : playerDrive === null
          ? robotDrive(car, null)
          : playerDrive;
      moveCar(car, drive, dt);
    }
    shoveCars();
    // Laps only count in a real race; in demo mode the cars just circulate.
    for (const car of cars) {
      measure(car);
      if (racing) flags |= crossLine(car, dt);
    }
    if (racing) race.allDone = cars.every((car) => car.done);
    placeCars();
    return flags;
  }

  gridUp();
  return { race, reset: gridUp, step: advance };
}
