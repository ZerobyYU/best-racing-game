// The loop as a closed Catmull-Rom spline, sampled evenly by arc length.
//
// A car never guesses where it is on the track: it asks this file, which
// hands back the nearest sample, how far along the loop that is, and how far
// sideways the car has strayed. The wall, the grass and the lap counter are
// all built on those three answers.

import { WAYMARKS, SAMPLES } from './config.js';

// One Catmull-Rom segment: p1 -> p2, eased by its neighbours p0 and p3.
function splinePoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t
      + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
      + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t
      + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
      + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function makeTrack() {
  const count = WAYMARKS.length;
  const perSegment = 24;

  // Walk the spline densely first, so the even resampling has something
  // smooth to measure along.
  const dense = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = WAYMARKS[(i - 1 + count) % count];
    const p1 = WAYMARKS[i];
    const p2 = WAYMARKS[(i + 1) % count];
    const p3 = WAYMARKS[(i + 2) % count];
    for (let j = 0; j < perSegment; j += 1) {
      dense.push(splinePoint(p0, p1, p2, p3, j / perSegment));
    }
  }

  // Arc length along the dense loop, one entry per dense point plus the
  // closing step back to the start.
  const cum = [0];
  for (let i = 1; i <= dense.length; i += 1) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[dense.length];
  const step = total / SAMPLES;

  // Pull out evenly spaced samples, each with its heading.
  const samples = [];
  let j = 0;
  for (let i = 0; i < SAMPLES; i += 1) {
    const target = i * step;
    while (j < dense.length - 1 && cum[j + 1] < target) j += 1;
    const a = dense[j];
    const b = dense[(j + 1) % dense.length];
    const segLen = cum[j + 1] - cum[j] || 1;
    const f = clamp01((target - cum[j]) / segLen);
    samples.push({
      x: a[0] + (b[0] - a[0]) * f,
      y: a[1] + (b[1] - a[1]) * f,
      along: target,
      angle: 0,
    });
  }
  for (let i = 0; i < SAMPLES; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % SAMPLES];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }

  // Rotate the samples so sample 0 is the start/finish line, at the first
  // waymark, and re-measure `along` from there.
  let start = 0;
  let best = Infinity;
  for (let i = 0; i < SAMPLES; i += 1) {
    const d = Math.hypot(samples[i].x - WAYMARKS[0][0], samples[i].y - WAYMARKS[0][1]);
    if (d < best) {
      best = d;
      start = i;
    }
  }
  const loop = [];
  for (let i = 0; i < SAMPLES; i += 1) {
    const s = samples[(start + i) % SAMPLES];
    loop.push({ x: s.x, y: s.y, angle: s.angle, along: i * step });
  }

  // A point on the loop `d` px past the line, wrapping around.
  function pointAt(d) {
    const wrapped = ((d % total) + total) % total;
    const fi = wrapped / step;
    const i0 = Math.floor(fi) % SAMPLES;
    const i1 = (i0 + 1) % SAMPLES;
    const f = fi - Math.floor(fi);
    const a = loop[i0];
    const b = loop[i1];
    return {
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      angle: a.angle,
      index: i0,
      along: wrapped,
    };
  }

  // The closest point on the loop to (x, y): which sample, how far along,
  // how far sideways (positive is left of the direction of travel), and the
  // point itself. `hint` is the sample index from last tick, so a moving car
  // only searches its neighbourhood; without one the whole loop is scanned.
  function nearest(x, y, hint) {
    let from = 0;
    let to = SAMPLES;
    if (Number.isInteger(hint)) {
      from = hint - 48;
      to = hint + 48;
    }
    let bestI = 0;
    let bestD = Infinity;
    for (let k = from; k < to; k += 1) {
      const i = ((k % SAMPLES) + SAMPLES) % SAMPLES;
      const s = loop[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) {
        bestD = d;
        bestI = i;
      }
    }
    // Refine: project onto the two segments touching the best sample and
    // keep whichever projection is closer.
    let px = loop[bestI].x;
    let py = loop[bestI].y;
    let along = loop[bestI].along;
    let projD = bestD;
    for (const [i0, i1] of [[bestI, (bestI + 1) % SAMPLES], [(bestI - 1 + SAMPLES) % SAMPLES, bestI]]) {
      const a = loop[i0];
      const b = loop[i1];
      const vx = b.x - a.x;
      const vy = b.y - a.y;
      const len2 = vx * vx + vy * vy || 1;
      const f = clamp01(((x - a.x) * vx + (y - a.y) * vy) / len2);
      const qx = a.x + vx * f;
      const qy = a.y + vy * f;
      const d = (qx - x) * (qx - x) + (qy - y) * (qy - y);
      if (d < projD) {
        projD = d;
        px = qx;
        py = qy;
        const span = (b.along - a.along + total) % total || step;
        along = (a.along + span * f) % total;
      }
    }
    const angle = loop[bestI].angle;
    const nx = -Math.sin(angle);
    const ny = Math.cos(angle);
    return {
      index: bestI,
      along,
      lateral: (x - px) * nx + (y - py) * ny,
      dist: Math.sqrt(projD),
      px,
      py,
      angle,
    };
  }

  // How much the loop turns between sample `index` and `ahead` samples
  // further on, in radians. A rival reads this to know a corner is coming
  // and how hard it is, without ever looking at the waymarks.
  function turnAhead(index, ahead) {
    const a = loop[((index % SAMPLES) + SAMPLES) % SAMPLES].angle;
    const b = loop[((index + ahead) % SAMPLES + SAMPLES) % SAMPLES].angle;
    let diff = b - a;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    return diff;
  }

  return {
    samples: loop,
    length: total,
    spacing: step,
    startAngle: loop[0].angle,
    pointAt,
    nearest,
    turnAhead,
  };
}
