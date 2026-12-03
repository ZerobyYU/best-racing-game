// Painting only: race state and a screen name in, pixels out. The 1280x720
// arena is fitted to the window and centred, the border filled with the
// surround colour. The whole loop stays in view at all times, so a single
// frame reads as a race: striped lawn, kerbs, the chequered line, the stand,
// four cars, and a HUD carrying lap, place, speed and clocks.

import { ARENA, DRIVERS, HANDLING, PAINT, TOTAL_LAPS, TYPEFACE } from './config.js';
import { LOOP, closestSample, sampleHeading } from './track.js';
import { makeDice } from './random.js';

export const VIEW_TITLE = 'title';
export const VIEW_LIGHTS = 'lights';
export const VIEW_RACE = 'race';
export const VIEW_PAUSED = 'paused';
export const VIEW_RESULTS = 'results';

const PLACE_WORDS = ['1st', '2nd', '3rd', '4th'];

// Scenery laid out once from a fixed seed, so every visit looks the same.
function layOutScenery() {
  const dice = makeDice(20261203);
  const trees = [];
  let tries = 0;
  while (trees.length < 34 && tries < 700) {
    tries += 1;
    const x = 30 + dice() * (ARENA.width - 60);
    const y = 30 + dice() * (ARENA.height - 60);
    if (closestSample(x, y).distance < LOOP.half + 52) continue;
    if (((x - 690) / 115) ** 2 + ((y - 420) / 82) ** 2 < 1) continue;
    if (x > 540 && x < 800 && y > 180 && y < 260) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.y - y) < 46)) continue;
    trees.push({ x, y, r: 13 + dice() * 9 });
  }
  return { trees };
}
const SCENERY = layOutScenery();

function clockText(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.--';
  const hundredths = Math.round(seconds * 100);
  const m = Math.floor(hundredths / 6000);
  const s = (hundredths % 6000) / 100;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function softRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function makePainter(canvas) {
  const ctx = canvas.getContext('2d');
  const backdrop = document.createElement('canvas');
  const bg = backdrop.getContext('2d', { alpha: false });
  const frame = { scale: 1, x: 0, y: 0 };
  const loopPath = new Path2D();
  for (let i = 0; i < LOOP.count; i += 1) {
    const p = LOOP.points[i];
    if (i === 0) loopPath.moveTo(p[0], p[1]);
    else loopPath.lineTo(p[0], p[1]);
  }
  loopPath.closePath();

  function fit() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    frame.scale = Math.min(width / ARENA.width, height / ARENA.height);
    frame.x = (width - ARENA.width * frame.scale) / 2;
    frame.y = (height - ARENA.height * frame.scale) / 2;
    backdrop.width = width;
    backdrop.height = height;
    bg.fillStyle = PAINT.surround;
    bg.fillRect(0, 0, width, height);
    bg.setTransform(frame.scale, 0, 0, frame.scale, frame.x, frame.y);
    paintLawn(bg);
    paintRoad(bg);
    paintScenery(bg);
    const sun = bg.createLinearGradient(0, 0, ARENA.width, ARENA.height);
    sun.addColorStop(0, 'rgba(255, 190, 96, 0.30)');
    sun.addColorStop(0.55, 'rgba(255, 175, 96, 0.06)');
    sun.addColorStop(1, 'rgba(70, 48, 84, 0.18)');
    bg.fillStyle = sun;
    bg.fillRect(0, 0, ARENA.width, ARENA.height);
  }

  const coarse = window.matchMedia('(pointer: coarse)');
  const fontCache = new Map();
  function label(value, x, y, size, color, align, weight) {
    const key = `${weight || 400}:${size}`;
    if (!fontCache.has(key)) fontCache.set(key, `${weight || 400} ${size}px ${TYPEFACE}`);
    ctx.font = fontCache.get(key);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
  }

  function paintLawn(c) {
    c.fillStyle = PAINT.lawnA;
    c.fillRect(0, 0, ARENA.width, ARENA.height);
    // Diagonal mowing stripes across the whole field.
    c.fillStyle = PAINT.lawnB;
    for (let x = -ARENA.height; x < ARENA.width; x += 96) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + 48, 0);
      c.lineTo(x + 48 + ARENA.height, ARENA.height);
      c.lineTo(x + ARENA.height, ARENA.height);
      c.closePath();
      c.fill();
    }
    // A lighter cut inside the loop, with its pond.
    c.fillStyle = PAINT.middle;
    c.beginPath();
    c.ellipse(640, 390, 330, 150, 0, 0, Math.PI * 2);
    c.fill();
    const water = c.createLinearGradient(640, 360, 740, 470);
    water.addColorStop(0, '#a5dccf');
    water.addColorStop(0.45, PAINT.water);
    water.addColorStop(1, '#256378');
    c.fillStyle = water;
    c.beginPath();
    c.ellipse(690, 420, 92, 52, -0.25, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.18)';
    c.beginPath();
    c.ellipse(672, 408, 46, 20, -0.25, 0, Math.PI * 2);
    c.fill();
    // A sandy run-off patch in the infield.
    c.fillStyle = PAINT.beach;
    c.beginPath();
    c.ellipse(430, 450, 66, 34, 0.4, 0, Math.PI * 2);
    c.fill();
  }

  function paintRoad(c) {
    // Kerbs: a pale ring, then red blocks over it.
    c.lineJoin = 'round';
    c.lineCap = 'butt';
    c.strokeStyle = PAINT.kerbPale;
    c.lineWidth = LOOP.half * 2 + 18;
    c.stroke(loopPath);
    c.strokeStyle = PAINT.kerbRed;
    c.setLineDash([30, 30]);
    c.stroke(loopPath);
    c.setLineDash([]);
    // Tarmac, a darker rim, and a dashed centre line.
    c.strokeStyle = PAINT.tarmac;
    c.lineWidth = LOOP.half * 2;
    c.stroke(loopPath);
    c.strokeStyle = PAINT.tarmacRim;
    c.lineWidth = 4;
    c.stroke(loopPath);
    c.strokeStyle = PAINT.centreLine;
    c.lineWidth = 3;
    c.setLineDash([22, 26]);
    c.stroke(loopPath);
    c.setLineDash([]);
    paintStartLine(c);
  }

  function paintStartLine(c) {
    const p = LOOP.points[0];
    const heading = sampleHeading(0);
    const cell = 9;
    const cols = Math.floor((LOOP.half * 2) / cell);
    c.save();
    c.translate(p[0], p[1]);
    c.rotate(heading);
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        c.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#ffffff';
        c.fillRect(-cell + row * cell, -cols * cell / 2 + col * cell, cell, cell);
      }
    }
    c.restore();
  }

  function paintScenery(c) {
    // The stand in the infield, clear of the road: roof, rows, and a crowd of dots.
    c.fillStyle = PAINT.standTop;
    softRect(c, 560, 200, 220, 34, 6);
    c.fill();
    c.fillStyle = PAINT.stand;
    softRect(c, 566, 208, 208, 22, 4);
    c.fill();
    const crowd = ['#ffd32a', '#ff6b81', '#7ed6ff', '#ffffff', '#2fd47a'];
    for (let i = 0; i < 28; i += 1) {
      c.fillStyle = crowd[i % crowd.length];
      c.fillRect(572 + (i % 14) * 14.5, 214 + Math.floor(i / 14) * 11, 9, 8);
    }
    // Trees: a soft shadow, a dark rim, a lighter crown.
    for (const tree of SCENERY.trees) {
      c.fillStyle = 'rgba(30, 49, 29, 0.22)';
      c.beginPath();
      c.ellipse(tree.x + tree.r * 0.75, tree.y + tree.r * 0.5, tree.r * 1.6, tree.r * 0.85, 0.48, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = PAINT.leafDeep;
      c.beginPath();
      c.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      c.fill();
      const crown = c.createRadialGradient(tree.x - 5, tree.y - 6, 1, tree.x, tree.y, tree.r);
      crown.addColorStop(0, '#93ba66');
      crown.addColorStop(0.65, PAINT.leaf);
      crown.addColorStop(1, PAINT.leafDeep);
      c.fillStyle = crown;
      c.beginPath();
      c.arc(tree.x - 2, tree.y - 2, tree.r * 0.72, 0, Math.PI * 2);
      c.fill();
    }
  }

  function paintCar(car) {
    const half = HANDLING.length / 2;
    const wide = HANDLING.width / 2;
    ctx.save();
    ctx.translate(car.x, car.y);
    // Drop shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(3, 5, half + 2, wide + 3, car.heading, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.heading);
    // Skid streaks in a hard turn; grass throws a wider dust wake.
    const load = Math.min(1, Math.abs(car.speed * car.steerSeen) / HANDLING.topSpeed);
    if (car.speed > 75 && (load > 0.2 || car.offRoad)) {
      const trail = car.offRoad ? 24 : 8 + load * 30;
      ctx.strokeStyle = car.offRoad ? 'rgba(231,204,143,0.6)' : 'rgba(15,19,26,0.45)';
      ctx.lineWidth = car.offRoad ? 4 : 2;
      ctx.beginPath();
      for (const side of [-1, 1]) {
        const y = side * (wide - 1);
        ctx.moveTo(-half + 4, y);
        ctx.quadraticCurveTo(-half - trail / 2, y, -half - trail, y + car.steerSeen * trail / 3);
      }
      ctx.stroke();
    }
    // Wheels: the front pair turns a little with the steering.
    ctx.fillStyle = '#141414';
    const steer = car.steerSeen * 0.35;
    for (const [wx, wy, front] of [[half - 8, -wide - 2, true], [half - 8, wide - 4, true], [-half + 10, -wide - 2, false], [-half + 10, wide - 4, false]]) {
      ctx.save();
      ctx.translate(wx, wy);
      if (front) ctx.rotate(steer);
      ctx.fillRect(-7, -3, 14, 6);
      ctx.restore();
    }
    // Body, nose, cockpit, rear wing and stripe.
    ctx.fillStyle = car.driver.shade;
    softRect(ctx, -half, -wide, HANDLING.length, HANDLING.width, 6);
    ctx.fill();
    ctx.fillStyle = car.driver.paint;
    softRect(ctx, -half + 2, -wide + 2, HANDLING.length - 4, HANDLING.width - 4, 5);
    ctx.fill();
    ctx.fillStyle = '#20242c';
    softRect(ctx, -6, -wide + 5, 16, HANDLING.width - 10, 4);
    ctx.fill();
    ctx.fillStyle = car.driver.shade;
    ctx.fillRect(-half - 2, -wide + 1, 5, HANDLING.width - 2);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(-2, -wide + 2, 4, HANDLING.width - 4);
    label(String(car.driver.plate), 2, 5, 12, '#ffffff', 'center', 800);
    ctx.restore();
  }

  // A gold marker over the player's car, so it is easy to follow. Painted
  // after the HUD and cards, so a panel never hides it.
  function paintPlayerMarker(car) {
    ctx.fillStyle = PAINT.medal;
    ctx.beginPath();
    ctx.moveTo(car.x, car.y - 30);
    ctx.lineTo(car.x - 8, car.y - 42);
    ctx.lineTo(car.x + 8, car.y - 42);
    ctx.closePath();
    ctx.fill();
    label('YOU', car.x, car.y - 46, 13, PAINT.medal, 'center', 800);
  }

  function glassPanel(x, y, w, h, rim) {
    ctx.fillStyle = PAINT.glass;
    softRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = rim || PAINT.glassRim;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function paintHud(race, view) {
    const player = race.player;
    ctx.textBaseline = 'alphabetic';
    // Lap and place, top left.
    glassPanel(16, 14, 210, 86);
    label(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 32, 48, 30, PAINT.ink, 'left', 800);
    label(`POS ${PLACE_WORDS[player.place - 1] || player.place}`, 32, 84, 24, PAINT.medal, 'left', 700);
    // Speed, top centre.
    glassPanel(ARENA.width / 2 - 105, 14, 210, 86);
    const speed = player.done ? player.doneSpeed : player.speed;
    label(`${Math.round(Math.abs(speed) * 0.9)}`, ARENA.width / 2, 66, 52, PAINT.ink, 'center', 800);
    label('km/h', ARENA.width / 2, 90, 16, PAINT.softInk, 'center', 600);
    // Clocks, top right.
    glassPanel(ARENA.width - 226, 14, 210, 86);
    const raceTime = player.done ? player.doneAt : race.clock;
    label(`TIME ${clockText(raceTime)}`, ARENA.width - 32, 44, 20, PAINT.ink, 'right', 700);
    label(`LAP ${clockText(raceTime - player.lapBegan)}`, ARENA.width - 32, 70, 20, PAINT.ink, 'right', 600);
    label(`BEST ${clockText(player.quickestLap)}`, ARENA.width - 32, 92, 20, PAINT.softInk, 'right', 600);
    // Minimap: a board on the infield, where it never covers the road.
    // (Not on the results screen: the results panel sits over this spot.)
    if (view !== VIEW_RESULTS) {
      const mw = 180;
      const mh = 112;
      const mx = 420;
      const my = 250;
      glassPanel(mx, my, mw, mh, PAINT.medal);
      const scale = Math.min((mw - 24) / ARENA.width, (mh - 24) / ARENA.height);
      const ox = mx + (mw - ARENA.width * scale) / 2;
      const oy = my + (mh - ARENA.height * scale) / 2;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(scale, scale);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 3 / scale;
      ctx.stroke(loopPath);
      ctx.restore();
      for (const car of race.cars) {
        ctx.fillStyle = car.driver.paint;
        ctx.beginPath();
        ctx.arc(ox + car.x * scale, oy + car.y * scale, car === player ? 6 : 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Keys hint, bottom left.
    if (!coarse.matches && view === VIEW_RACE) label('↑ accelerate   ↓ brake   ← → steer   P pause', 20, ARENA.height - 22, 16, 'rgba(255,255,255,0.75)', 'left', 600);
  }

  function centreCard(title, lines, prompt, accent) {
    const width = 620;
    const height = 150 + lines.length * 36;
    const x = (ARENA.width - width) / 2;
    const y = (ARENA.height - height) / 2;
    ctx.fillStyle = PAINT.glass;
    softRect(ctx, x, y, width, height, 14);
    ctx.fill();
    ctx.strokeStyle = PAINT.glassRim;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textBaseline = 'alphabetic';
    label(title, ARENA.width / 2, y + 74, 52, accent || PAINT.ink, 'center', 800);
    for (let index = 0; index < lines.length; index += 1) {
      label(lines[index], ARENA.width / 2, y + 122 + index * 36, 22, PAINT.softInk, 'center', 600);
    }
    label(prompt, ARENA.width / 2, y + height - 34, 22, PAINT.medal, 'center', 700);
  }

  // One frame: the circuit, then the HUD or a card for the screen the game is on.
  function paint(race, view, best, extra) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(backdrop, 0, 0);
    ctx.setTransform(frame.scale, 0, 0, frame.scale, frame.x, frame.y);
    for (const car of race.cars) paintCar(car);
    if (view === VIEW_TITLE) {
      const lines = [
        '3 laps · 4 cars · first across the line wins',
        coarse.matches ? 'Use the on-screen arrows, gas and brake.' : '← → steer   ·   ↑ accelerate   ·   ↓ brake',
      ];
      if (best) lines.push(`Best result: ${best}`);
      centreCard('SUNSET GRAND PRIX', lines, coarse.matches ? 'Tap to start' : 'Press Space or click to start', PAINT.medal);
    } else {
      paintHud(race, view);
      if (view === VIEW_LIGHTS) {
        const count = extra && extra.count !== undefined ? extra.count : 3;
        label(count === 0 ? 'GO!' : String(count), ARENA.width / 2, ARENA.height / 2 + 40, 150, count === 0 ? PAINT.go : PAINT.medal, 'center', 800);
      } else if (view === VIEW_PAUSED) {
        centreCard('PAUSED', ['The race will wait for you.'], coarse.matches ? 'Tap to resume' : 'Press P to resume');
      } else if (view === VIEW_RESULTS) {
        const player = race.player;
        const rows = [...race.cars]
          .sort((a, b) => a.place - b.place)
          .map((car) => `${PLACE_WORDS[car.place - 1]}  ${car.driver.tag}   ${car.done ? clockText(car.doneAt) : 'still racing'}`);
        const lines = [
          `Total time ${clockText(player.doneAt)}   Best lap ${clockText(player.quickestLap)}`,
          '',
          ...rows,
        ];
        centreCard(`FINISH — ${PLACE_WORDS[player.place - 1].toUpperCase()} PLACE`, lines, coarse.matches ? 'Tap to race again' : 'Press Space or click to race again', player.place === 1 ? PAINT.medal : PAINT.ink);
      }
    }
    paintPlayerMarker(race.player);
  }

  fit();
  window.addEventListener('resize', fit);
  return { draw: paint };
}
