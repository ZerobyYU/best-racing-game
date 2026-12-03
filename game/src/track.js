// The circuit as geometry. The waymarks from config become a closed Catmull-Rom
// spline, resampled so the points sit at equal distances along the road. Every
// question the race asks about the road — am I on it, which way does it point,
// how far along am I — is answered from those samples.

import { LOOP_MARKS, ROAD_HALF } from './config.js';

// Points around the loop; finer sampling makes the racing line smoother.
const SAMPLE_COUNT = 360;

function gap(a, b) {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

// One Catmull-Rom span between p1 and p2, eased by its neighbours.
function splineSpan(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const blend = (a, b, c, d) =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return [blend(p0[0], p1[0], p2[0], p3[0]), blend(p0[1], p1[1], p2[1], p3[1])];
}

function rawSamples() {
  const marks = LOOP_MARKS;
  const n = marks.length;
  const perMark = SAMPLE_COUNT / n;
  const points = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = marks[(i - 1 + n) % n];
    const p1 = marks[i];
    const p2 = marks[(i + 1) % n];
    const p3 = marks[(i + 2) % n];
    for (let k = 0; k < perMark; k += 1) points.push(splineSpan(p0, p1, p2, p3, k / perMark));
  }
  return points;
}

// Walk the raw polyline and drop a point every `step` pixels, so spacing is
// even and one sample always means the same stretch of road.
function evenSamples(raw) {
  const total = raw.reduce((sum, p, i) => sum + gap(p, raw[(i + 1) % raw.length]), 0);
  const step = total / SAMPLE_COUNT;
  const even = [raw[0]];
  let travelled = 0;
  let j = 0;
  for (let i = 1; i < SAMPLE_COUNT; i += 1) {
    const target = i * step;
    while (travelled + gap(raw[j], raw[(j + 1) % raw.length]) < target) {
      travelled += gap(raw[j], raw[(j + 1) % raw.length]);
      j = (j + 1) % raw.length;
    }
    const a = raw[j];
    const b = raw[(j + 1) % raw.length];
    const seg = gap(a, b);
    const t = seg === 0 ? 0 : (target - travelled) / seg;
    even.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return { points: even, step, total };
}

const built = evenSamples(rawSamples());
export const LOOP = {
  points: built.points,
  count: SAMPLE_COUNT,
  step: built.step,
  length: built.total,
  half: ROAD_HALF,
};

// Closest centreline sample to a spot, and how far off the line it is.
export function closestSample(x, y) {
  let best = 0;
  let bestSq = Infinity;
  for (let i = 0; i < SAMPLE_COUNT; i += 1) {
    const p = LOOP.points[i];
    const dSq = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (dSq < bestSq) {
      bestSq = dSq;
      best = i;
    }
  }
  return { index: best, distance: Math.sqrt(bestSq) };
}

// Which way the road is heading at a sample, in radians.
export function sampleHeading(index) {
  const a = LOOP.points[index];
  const b = LOOP.points[(index + 1) % SAMPLE_COUNT];
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

// On the tarmac?
export function isOnRoad(x, y) {
  return closestSample(x, y).distance <= LOOP.half;
}

// Inside the loop (the infield), by the even-odd rule.
export function isInfield(x, y) {
  let inside = false;
  const pts = LOOP.points;
  for (let i = 0, k = pts.length - 1; i < pts.length; k = i, i += 1) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xk = pts[k][0];
    const yk = pts[k][1];
    if (yi > y !== yk > y && x < ((xk - xi) * (y - yi)) / (yk - yi) + xi) inside = !inside;
  }
  return inside;
}
