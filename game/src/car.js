// One race car: position, heading, speed and the arcade physics that make it feel
// like driving — acceleration, braking, steering that bites harder at speed, drift
// when you throw it into a corner, and a hard shove back onto the asphalt when you
// run wide. The same class drives the player and the AI rivals.

import { GAME, BOOST_PADS } from './config.js';

export class Car {
  constructor(def, x, y, angle) {
    this.def = def;
    this.name = def.name;
    this.color = def.color;
    this.dark = def.dark;
    this.accent = def.accent;
    this.isPlayer = def.isPlayer;
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.speed = 0;
    this.topSpeed = def.topSpeed;
    this.accel = def.accel;
    this.grip = def.grip;
    this.steer = 0;          // -1..1, smoothed
    this.drifting = false;
    this.boostTimer = 0;
    this.offTrack = false;
    this.wasBeyond = false;
    this.skidMarks = [];
    this.lap = 1;
    this.progress = 0;       // total race progress in laps, for standings
    this.totalDistance = 0;
    this.finished = false;
    this.finishTime = 0;
    this.hint = 0;           // nearest-sample hint for the track lookup
  }

  // throttle 0..1, brake 0..1, steer -1..1, dt seconds. Returns nothing; the race
  // reads speed, position and the drift flag.
  update(throttle, brake, steer, dt, track) {
    const targetSteer = Math.max(-1, Math.min(1, steer));
    this.steer += (targetSteer - this.steer) * Math.min(1, dt * 9);

    const boosting = this.boostTimer > 0;
    if (boosting) this.boostTimer -= dt;
    const maxSpeed = this.topSpeed * (boosting ? 1.35 : 1);

    // Engine and brakes.
    if (throttle > 0) this.speed += this.accel * throttle * dt * (this.speed < 0 ? 2.2 : 1);
    if (brake > 0) {
      this.speed -= (this.speed > 0 ? 620 : 260) * brake * dt;
      if (this.speed < -120) this.speed = -120;
    }
    // Drag and rolling resistance, much heavier off the asphalt.
    const drag = this.offTrack ? 1.6 : 0.22;
    this.speed -= this.speed * drag * dt;
    if (Math.abs(this.speed) < 4 && throttle === 0) this.speed = 0;
    if (this.speed > maxSpeed) this.speed = Math.max(maxSpeed, this.speed - 500 * dt);

    // Steering: the car turns quickest at middling speed and calms down as it goes
    // faster, so a tap of the keys bends the line without spinning the car — but a
    // hard turn at full speed still scrubs speed off and leaves the rear end loose.
    const speedAbs = Math.abs(this.speed);
    const lowSpeed = Math.min(1, speedAbs / 140);
    const highSpeedCalm = 1 - 0.38 * Math.min(1, speedAbs / this.topSpeed);
    const turnRate = this.grip * lowSpeed * highSpeedCalm * this.steer;
    this.angle += turnRate * dt * (this.speed < 0 ? -1 : 1);
    this.drifting = Math.abs(this.steer) > 0.85 && Math.abs(this.speed) > 300;
    if (this.drifting) this.speed -= 60 * dt;

    const nx = this.x + Math.cos(this.angle) * this.speed * dt;
    const ny = this.y + Math.sin(this.angle) * this.speed * dt;
    this.x = nx;
    this.y = ny;

    // Stay near the road: off the asphalt the car drags, and past the run-off it is
    // pushed back with a thud instead of escaping the world. The thud costs speed
    // once, on entry — after that the car can still steer and drive itself back
    // onto the asphalt, slowly, instead of being pinned at zero.
    const near = track.nearestIndex(this.x, this.y, this.hint);
    this.hint = near.index;
    const lat = track.lateral(this.x, this.y, near.index);
    const over = Math.abs(lat) - track.halfWidth;
    this.offTrack = over > 0;
    if (over > 90) {
      const s = track.samples[near.index];
      const push = over - 90;
      const nx2 = -Math.sin(s.angle) * Math.sign(lat);
      const ny2 = Math.cos(s.angle) * Math.sign(lat);
      this.x -= nx2 * push;
      this.y -= ny2 * push;
      if (!this.wasBeyond) this.speed *= 0.6;
      this.wasBeyond = true;
    } else {
      this.wasBeyond = false;
    }
    if (this.drifting && Math.abs(this.speed) > 120) {
      this.skidMarks.push({ x: this.x, y: this.y, angle: this.angle, life: 1 });
      if (this.skidMarks.length > 90) this.skidMarks.shift();
    }
    for (const m of this.skidMarks) m.life -= dt * 0.25;
    this.skidMarks = this.skidMarks.filter((m) => m.life > 0);
  }

  // Keep two cars from driving through each other: a soft shove apart, and the
  // slower car loses a little speed.
  collideWith(other) {
    const dx = other.x - this.x;
    const dy = other.y - this.y;
    const d = Math.hypot(dx, dy);
    const min = 44;
    if (d > 0.01 && d < min) {
      const push = (min - d) / 2;
      const ux = dx / d;
      const uy = dy / d;
      this.x -= ux * push;
      this.y -= uy * push;
      other.x += ux * push;
      other.y += uy * push;
      if (this.speed > other.speed) this.speed *= 0.92;
      else other.speed *= 0.92;
    }
  }

  // Boost pads: crossing one at speed fires a short burst.
  checkBoost(track) {
    if (this.boostTimer > 0) return false;
    const near = track.nearestIndex(this.x, this.y, this.hint);
    const p = track.progress(near.index);
    for (const pad of BOOST_PADS) {
      if (Math.abs(p - pad.progress) < 0.012 && Math.abs(track.lateral(this.x, this.y, near.index) - pad.offset) < 46) {
        this.boostTimer = 1.6;
        return true;
      }
    }
    return false;
  }
}
