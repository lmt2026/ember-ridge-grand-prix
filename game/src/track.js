// The circuit: a closed Catmull-Rom spline through the control points, sampled into a
// dense centreline. Everything about racing on the track — where the car is, how far
// around the lap it has come, whether it is off the asphalt — is answered here.

import { TRACK_POINTS, GAME } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor() {
    this.points = TRACK_POINTS;
    this.samples = [];
    this.cumulative = [0];
    const perSegment = 24;
    const n = this.points.length;
    for (let i = 0; i < n; i++) {
      const p0 = this.points[(i - 1 + n) % n];
      const p1 = this.points[i];
      const p2 = this.points[(i + 1) % n];
      const p3 = this.points[(i + 2) % n];
      for (let j = 0; j < perSegment; j++) {
        const [x, y] = catmullRom(p0, p1, p2, p3, j / perSegment);
        this.samples.push({ x, y, angle: 0 });
        const prev = this.samples[this.samples.length - 2];
        if (prev) {
          const d = Math.hypot(x - prev.x, y - prev.y);
          this.cumulative.push(this.cumulative[this.cumulative.length - 1] + d);
        }
      }
    }
    this.length = this.cumulative[this.cumulative.length - 1];
    // Close the loop for distance accounting.
    this.cumulative.push(this.length + Math.hypot(
      this.samples[0].x - this.samples[this.samples.length - 1].x,
      this.samples[0].y - this.samples[this.samples.length - 1].y,
    ));
    for (let i = 0; i < this.samples.length; i++) {
      const a = this.samples[i];
      const b = this.samples[(i + 1) % this.samples.length];
      a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    }
    this.halfWidth = GAME.trackWidth / 2;
  }

  // Index of the centreline sample nearest to (x, y), searching outward from a hint
  // so a car moving at speed never snaps to the wrong side of the loop.
  nearestIndex(x, y, hint = 0) {
    const total = this.samples.length;
    let best = hint;
    let bestDist = Infinity;
    const window = 60;
    for (let k = -window; k <= window; k++) {
      const i = (((hint + k) % total) + total) % total;
      const s = this.samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestDist) { bestDist = d; best = i; }
    }
    // If the hint was stale (teleports, shot scenes), fall back to a full scan.
    if (bestDist > (this.halfWidth + 220) * (this.halfWidth + 220)) {
      for (let i = 0; i < total; i++) {
        const s = this.samples[i];
        const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
        if (d < bestDist) { bestDist = d; best = i; }
      }
    }
    return { index: best, distance: Math.sqrt(bestDist) };
  }

  // Signed lateral offset from the centreline: negative is left of the racing line.
  lateral(x, y, index) {
    const s = this.samples[index];
    const dx = x - s.x;
    const dy = y - s.y;
    return dx * -Math.sin(s.angle) + dy * Math.cos(s.angle);
  }

  // Lap progress 0..1 for a centreline index.
  progress(index) {
    return this.cumulative[index] / this.length;
  }

  // Point on the centreline at lap progress p, plus its heading.
  pointAt(p) {
    const d = ((p % 1) + 1) % 1 * this.length;
    let lo = 0;
    let hi = this.cumulative.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.cumulative[mid] <= d) lo = mid; else hi = mid;
    }
    const i = lo % this.samples.length;
    return { x: this.samples[i].x, y: this.samples[i].y, angle: this.samples[i].angle, index: i };
  }

  // Curvature ahead: how sharply the road bends in the next stretch, 0 on a straight.
  bendAhead(index, lookahead) {
    const total = this.samples.length;
    const a0 = this.samples[index].angle;
    const a1 = this.samples[(index + lookahead) % total].angle;
    let diff = a1 - a0;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    return diff;
  }
}
