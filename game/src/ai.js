// The rival driver: each AI car follows the racing line, brakes early for corners
// that reward it, picks its own line through the field, and — within a small band —
// keeps the race close, so the player is never alone at the front or buried at the back.

export class AiDriver {
  constructor(car, track, skill) {
    this.car = car;
    this.track = track;
    this.skill = skill;           // 0..1: how late it brakes and how hard it pushes
    this.lineOffset = (Math.random() - 0.5) * 44;
    this.targetSpeed = car.topSpeed;
    this.wobble = Math.random() * Math.PI * 2;
    this.thinkTimer = 0;
  }

  // Decide throttle, brake and steering for this frame. Returns { throttle, brake, steer }.
  drive(dt, playerProgress) {
    const car = this.car;
    const track = this.track;
    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0) {
      this.thinkTimer = 0.4 + Math.random() * 0.4;
      // A fresh line through the next corner, so rivals do not parade in single file.
      this.lineOffset = (Math.random() - 0.5) * 52;
    }

    const near = track.nearestIndex(car.x, car.y, car.hint);
    const ahead = track.samples[(near.index + 26) % track.samples.length];
    const bend = track.bendAhead(near.index, 24);
    // Corners reward braking early: the sharper the bend ahead, the slower the target.
    const cornerSlow = Math.min(1, Math.abs(bend) * 1.8);
    let target = car.topSpeed * (1 - cornerSlow * (0.72 - this.skill * 0.18));

    // Rubber band: a rival far behind the player finds a little extra pace, and one
    // far ahead eases off — the field stays close for a whole race.
    const gap = playerProgress - car.progress;
    if (gap > 0.25) target *= 1.08;
    if (gap < -0.25) target *= 0.93;

    const lat = track.lateral(car.x, car.y, near.index);
    const wantX = ahead.x - Math.sin(ahead.angle) * this.lineOffset;
    const wantY = ahead.y + Math.cos(ahead.angle) * this.lineOffset;
    const wantAngle = Math.atan2(wantY - car.y, wantX - car.x);
    let steerDiff = wantAngle - car.angle;
    while (steerDiff > Math.PI) steerDiff -= 2 * Math.PI;
    while (steerDiff < -Math.PI) steerDiff += 2 * Math.PI;

    const throttle = car.speed < target ? 1 : 0;
    const brake = car.speed > target + 40 ? 1 : 0;
    const steer = Math.max(-1, Math.min(1, steerDiff * 2.4 - lat * 0.012));
    return { throttle, brake, steer };
  }
}
