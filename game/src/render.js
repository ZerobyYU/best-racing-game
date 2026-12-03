// All painting: the loop, the cars, the HUD, the cards.
//
// The camera never moves — the whole loop is always on screen — so this file
// is one big draw of a fixed 1280x720 scene, which main.js scales to fit the
// window. Draw order is the depth order: grass, infield, water and sand,
// trees, the loop itself, the stand, the cars, then the interface.

import {
  VIEW_W, VIEW_H, LAPS, PALETTE, STAND, POND, SAND, TREES, MINIMAP,
  TRACK_HALF, KERB, CAR_LENGTH, CAR_WIDTH, KMH,
} from './config.js';

export const VIEW_TITLE = 'title';
export const VIEW_RACE = 'race';
export const VIEW_RESULTS = 'results';

export function fmtTime(s) {
  if (s === null || s === undefined || !Number.isFinite(s)) return '--:--.--';
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  return `${m}:${sec < 10 ? '0' : ''}${sec.toFixed(2)}`;
}

export function fmtPlace(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function card(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = PALETTE.hud;
  ctx.fill();
}

function drawGrass(ctx) {
  ctx.fillStyle = PALETTE.grassA;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Mown stripes, diagonal across the whole field.
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = PALETTE.grassB;
  const span = Math.hypot(VIEW_W, VIEW_H);
  for (let x = -span; x < span; x += 96) {
    ctx.fillRect(x, -span, 48, span * 2);
  }
  ctx.restore();
  // A lighter infield oval, so the loop reads as a circuit in a park.
  ctx.fillStyle = PALETTE.infield;
  ctx.beginPath();
  ctx.ellipse(640, 380, 480, 225, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawScenery(ctx) {
  // The pond, with a lighter patch where the sun hits it.
  ctx.fillStyle = PALETTE.pond;
  ctx.beginPath();
  ctx.ellipse(POND.x, POND.y, POND.rx, POND.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.pondHi;
  ctx.beginPath();
  ctx.ellipse(POND.x - 18, POND.y - 10, POND.rx * 0.55, POND.ry * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // The sand patch.
  ctx.fillStyle = PALETTE.sand;
  ctx.beginPath();
  ctx.ellipse(SAND.x, SAND.y, SAND.rx, SAND.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  // Trees: a dark ring, a green crown, a lighter crown offset to the sun.
  for (const [x, y, r] of TREES) {
    ctx.fillStyle = PALETTE.treeShade;
    ctx.beginPath();
    ctx.arc(x, y, r + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.tree;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.treeHi;
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTrack(ctx, track) {
  const pts = track.samples;
  const n = pts.length;
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i <= n; i += 1) ctx.lineTo(pts[i % n].x, pts[i % n].y);
    ctx.closePath();
  };

  // Kerbs: short alternating red and white bites along both edges, drawn
  // as one wide dashed stroke per colour.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  for (let colour = 0; colour < 2; colour += 1) {
    ctx.strokeStyle = colour === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
    ctx.lineWidth = (TRACK_HALF + KERB) * 2;
    ctx.setLineDash([26, 26]);
    ctx.lineDashOffset = colour === 0 ? 0 : 26;
    trace();
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Asphalt with a darker edge, then the dashed centre line.
  ctx.strokeStyle = PALETTE.asphaltEdge;
  ctx.lineWidth = TRACK_HALF * 2 + 3;
  trace();
  ctx.stroke();
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = TRACK_HALF * 2;
  trace();
  ctx.stroke();
  ctx.strokeStyle = PALETTE.centreLine;
  ctx.lineWidth = 3;
  ctx.setLineDash([20, 24]);
  trace();
  ctx.stroke();
  ctx.setLineDash([]);

  // The chequered start/finish band across the loop at sample 0.
  const s0 = pts[0];
  const tx = Math.cos(s0.angle);
  const ty = Math.sin(s0.angle);
  const nx = -ty;
  const ny = tx;
  const cell = (TRACK_HALF * 2) / 10;
  for (let row = -5; row < 5; row += 1) {
    for (let col = 0; col < 2; col += 1) {
      const cx = s0.x + nx * (row * cell + cell / 2) + tx * (col * 9 - 9);
      const cy = s0.y + ny * (row * cell + cell / 2) + ty * (col * 9 - 9);
      ctx.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#f5f2e8';
      ctx.fillRect(cx - cell / 2, cy - 4.5, cell, 9);
    }
  }
}

function drawStand(ctx) {
  // The grandstand: a purple block with a roof and a crowd of dots.
  roundRect(ctx, STAND.x, STAND.y, STAND.w, STAND.h, 6);
  ctx.fillStyle = PALETTE.stand;
  ctx.fill();
  ctx.fillStyle = PALETTE.standRoof;
  ctx.fillRect(STAND.x, STAND.y, STAND.w, 7);
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 18; col += 1) {
      const x = STAND.x + 8 + col * 8.6;
      const y = STAND.y + 13 + row * 8;
      ctx.fillStyle = PALETTE.crowd[(row * 18 + col * 5) % PALETTE.crowd.length];
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawCars(ctx, race) {
  for (const car of race.cars) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    // Wheels, then the body, so the body overlaps their inner edges.
    ctx.fillStyle = '#181818';
    for (const [wx, wy] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) {
      ctx.fillRect(wx - 3, wy - 2, 6, 4);
    }
    roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 5);
    ctx.fillStyle = car.driver.body;
    ctx.fill();
    ctx.strokeStyle = car.driver.trim;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Nose stripe and windshield.
    ctx.fillStyle = car.driver.trim;
    ctx.fillRect(CAR_LENGTH / 2 - 6, -CAR_WIDTH / 2 + 2, 4, CAR_WIDTH - 4);
    ctx.fillStyle = '#20242c';
    ctx.fillRect(-2, -CAR_WIDTH / 2 + 2, 7, CAR_WIDTH - 4);
    // The number, readable from above.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.driver.number), -6, 0.5);
    ctx.restore();
    // The player's marker, floating above the car.
    if (car.driver.player) {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('YOU', car.x, car.y - 20);
      ctx.beginPath();
      ctx.moveTo(car.x - 5, car.y - 17);
      ctx.lineTo(car.x + 5, car.y - 17);
      ctx.lineTo(car.x, car.y - 11);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawMinimap(ctx, race) {
  card(ctx, MINIMAP.x, MINIMAP.y, MINIMAP.w, MINIMAP.h);
  const pad = 12;
  const sx = (MINIMAP.w - pad * 2) / VIEW_W;
  const sy = (MINIMAP.h - pad * 2) / VIEW_H;
  const scale = Math.min(sx, sy);
  const ox = MINIMAP.x + pad + ((MINIMAP.w - pad * 2) - VIEW_W * scale) / 2;
  const oy = MINIMAP.y + pad + ((MINIMAP.h - pad * 2) - VIEW_H * scale) / 2;
  ctx.strokeStyle = 'rgba(244, 241, 230, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const pts = race.track.samples;
  ctx.moveTo(ox + pts[0].x * scale, oy + pts[0].y * scale);
  for (let i = 1; i <= pts.length; i += 1) {
    const p = pts[i % pts.length];
    ctx.lineTo(ox + p.x * scale, oy + p.y * scale);
  }
  ctx.closePath();
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.driver.body;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car.driver.player ? 4.5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.driver.player) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function drawHud(ctx, race) {
  const me = race.player();
  const lap = Math.max(1, Math.min(LAPS, me.lap || 1));
  const lapTime = me.finished
    ? me.lapTimes[me.lapTimes.length - 1]
    : race.race.time - me.lapStart;
  ctx.textBaseline = 'alphabetic';

  // Top left: lap and place.
  card(ctx, 16, 14, 196, 66);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${lap}/${LAPS}`, 30, 42);
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(`POS ${fmtPlace(me.place)}`, 30, 68);

  // Top centre: speed.
  card(ctx, 515, 14, 250, 66);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(Math.abs(me.speed) * KMH)), 640, 56);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(244, 241, 230, 0.75)';
  ctx.fillText('km/h', 640, 74);

  // Top right: the clocks.
  card(ctx, 1068, 14, 196, 66);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`TIME ${fmtTime(race.race.time)}`, 1250, 36);
  ctx.fillText(`LAP ${fmtTime(lapTime)}`, 1250, 58);
  ctx.fillText(`BEST ${fmtTime(me.bestLap)}`, 1250, 78);

  drawMinimap(ctx, race);

  // Bottom left: the keys, out of the way of the road.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('\u2191 accelerate   \u2193 brake   \u2190 \u2192 steer   P pause   R restart', 16, 704);
}

function drawTitle(ctx, best) {
  card(ctx, 360, 235, 560, 205);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText('SUNSET GRAND PRIX', 640, 292);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('3 laps \u00b7 4 cars \u00b7 first across the line wins', 640, 328);
  ctx.fillText('\u2190 \u2192 steer    \u2191 accelerate    \u2193 brake', 640, 360);
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillText('Press Space or click to start', 640, 398);
  if (best) {
    ctx.fillStyle = 'rgba(244, 241, 230, 0.8)';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(best, 640, 426);
  }
}

function drawResults(ctx, race) {
  const me = race.player();
  card(ctx, 360, 165, 560, 320);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(`FINISH \u2014 ${fmtPlace(me.place).toUpperCase()} PLACE`, 640, 222);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(`Total time ${fmtTime(me.finishTime)}    Best lap ${fmtTime(me.bestLap)}`, 640, 258);
  const names = [...race.cars].sort((a, b) => (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity));
  names.forEach((car, i) => {
    const y = 296 + i * 30;
    ctx.fillStyle = car.driver.player ? PALETTE.accent : PALETTE.hudText;
    ctx.font = 'bold 19px system-ui, sans-serif';
    const time = car.finishTime === null ? 'racing\u2026' : fmtTime(car.finishTime);
    ctx.fillText(`${fmtPlace(i + 1)}  ${car.driver.name}  ${time}`, 640, y);
  });
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press Space or click to race again', 640, 448);
  if (race.newBest) {
    ctx.fillStyle = '#7ce38b';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('\u2605 New best!', 640, 472);
  }
}

function drawCountdown(ctx, race) {
  if (race.phase !== 'countdown') return;
  const n = Math.ceil(race.countdown);
  if (n <= 0) return;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(8, 24, 14, 0.55)';
  ctx.beginPath();
  ctx.arc(640, 330, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = n === 1 ? '#7ce38b' : PALETTE.accent;
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText(String(n), 640, 358);
}

function drawGo(ctx, race) {
  if (race.phase !== 'racing' || race.race.time > 0.7) return;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7ce38b';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText('GO!', 640, 358);
}

function drawPaused(ctx) {
  card(ctx, 490, 300, 300, 110);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('PAUSED', 640, 348);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Press P to resume', 640, 380);
}

// The static layer: grass, scenery, loop and stand, painted once per track.
let staticLayer = null;
let staticFor = null;

function buildStaticLayer(track) {
  const layer = document.createElement('canvas');
  layer.width = VIEW_W;
  layer.height = VIEW_H;
  const g = layer.getContext('2d');
  drawGrass(g);
  drawScenery(g);
  drawTrack(g, track);
  drawStand(g);
  return layer;
}

export function drawRace(ctx, race, view, best) {
  // The grass, the scenery and the loop never change, so they are painted
  // once onto an offscreen layer and blitted each frame; only the cars and
  // the interface are drawn live. Same picture, a fraction of the work.
  if (staticFor !== race.track) {
    staticLayer = buildStaticLayer(race.track);
    staticFor = race.track;
  }
  ctx.drawImage(staticLayer, 0, 0);
  drawCars(ctx, race);
  if (view === VIEW_RACE) {
    drawHud(ctx, race);
    drawCountdown(ctx, race);
    drawGo(ctx, race);
  } else if (view === VIEW_TITLE) {
    drawTitle(ctx, best);
  } else if (view === VIEW_RESULTS) {
    drawResults(ctx, race);
  }
  if (race.paused) drawPaused(ctx);
}
