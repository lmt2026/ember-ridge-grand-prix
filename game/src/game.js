// The race itself: the start countdown, the laps, the clock, the standings and the
// finish. One class owns the race state; the cars, the track and the renderer do
// the driving and the drawing.

import { GAME, CARS } from './config.js';
import { Track } from './track.js';
import { Car } from './car.js';
import { AiDriver } from './ai.js';

export class Race {
  constructor(seed = 7) {
    this.seed = seed;
    this.track = new Track();
    this.cars = [];
    this.drivers = [];
    this.phase = 'title';       // title | countdown | racing | finished | paused
    this.countdownT = 0;
    this.countdownValue = '3';
    this.raceTime = 0;
    this.lapTime = 0;
    this.bestLap = 0;
    this.lapStart = 0;
    this.message = '';
    this.messageTimer = 0;
    this.particles = [];
    this.time = 0;
    this.playerWon = false;
    this.player = null;
    this.wrongWayTimer = 0;
    this.lastProgress = 0;
  }

  get state() {
    return {
      track: this.track,
      cars: this.cars,
      player: this.player,
      phase: this.phase,
      raceTime: this.raceTime,
      lapTime: this.lapTime,
      bestLap: this.bestLap,
      message: this.message,
      particles: this.particles,
      time: this.time,
      playerWon: this.playerWon,
      countdownValue: this.countdownValue,
    };
  }

  placeOnGrid() {
    this.cars = [];
    this.drivers = [];
    // Staggered two-by-two on the grid, just behind the start line.
    const slots = [
      { p: -0.012, off: -26 }, { p: -0.012, off: 26 },
      { p: -0.024, off: -26 }, { p: -0.024, off: 26 },
    ];
    CARS.forEach((def, i) => {
      const slot = slots[i];
      const spot = this.track.pointAt(slot.p);
      const x = spot.x - Math.sin(spot.angle) * slot.off;
      const y = spot.y + Math.cos(spot.angle) * slot.off;
      const car = new Car(def, x, y, spot.angle);
      car.hint = spot.index;
      car.progressIndex = slot.p * this.track.samples.length;
      car.lastIndex = spot.index;
      this.cars.push(car);
      if (def.isPlayer) this.player = car;
      else this.drivers.push(new AiDriver(car, this.track, 0.74 + i * 0.07));
    });
    this.raceTime = 0;
    this.lapTime = 0;
    this.bestLap = 0;
    this.lapStart = 0;
    this.particles = [];
    this.playerWon = false;
    this.message = '';
    this.lastProgress = 0;
    this.wrongWayTimer = 0;
  }

  startCountdown(sound) {
    this.placeOnGrid();
    this.phase = 'countdown';
    this.countdownT = 0;
    this.countdownValue = '3';
    if (sound) sound.countdown();
  }

  startRace() {
    this.placeOnGrid();
    this.phase = 'racing';
  }

  update(dt, input, sound) {
    this.time += dt;
    if (this.messageTimer > 0) {
      this.messageTimer -= dt;
      if (this.messageTimer <= 0) this.message = '';
    }
    if (this.phase === 'countdown') {
      this.countdownT += dt;
      const n = Math.floor(this.countdownT / 0.75);
      this.countdownValue = n < 3 ? String(3 - n) : 'GO!';
      if (this.countdownT >= 3) {
        this.phase = 'racing';
        this.showMessage('GO!', 0.9);
      }
      return;
    }
    if (this.phase !== 'racing') return;

    this.raceTime += dt;
    this.lapTime = this.raceTime - this.lapStart;

    // Player.
    const throttle = input.up ? 1 : 0;
    const brake = input.down ? 1 : 0;
    this.player.update(throttle, brake, input.steer, dt, this.track);
    if (this.player.checkBoost(this.track)) this.showMessage('BOOST!', 0.9);
    this.updateProgress(this.player, dt);

    // Rivals.
    for (const driver of this.drivers) {
      const cmd = driver.drive(dt, this.player.progress);
      driver.car.update(cmd.throttle, cmd.brake, cmd.steer, dt, this.track);
      driver.car.checkBoost(this.track);
      this.updateProgress(driver.car, dt);
    }
    // Car-to-car contact.
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        this.cars[i].collideWith(this.cars[j]);
      }
    }
    this.spawnDust(dt);
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    // Wrong-way warning.
    if (this.player.progress < this.lastProgress - 0.002 && Math.abs(this.player.speed) > 60) {
      this.wrongWayTimer += dt;
      if (this.wrongWayTimer > 0.8) this.showMessage('WRONG WAY!', 1.2);
    } else {
      this.wrongWayTimer = 0;
    }
    this.lastProgress = this.player.progress;

    // Lap and finish, for every car — the rivals earn real lap times too.
    for (const car of this.cars) {
      this.checkLap(car);
      if (!car.finished && car.lap > GAME.laps) this.finishCar(car);
    }
    if (this.player.finished) this.endRace(sound);
    if (sound) {
      sound.setEngine(Math.min(1, Math.abs(this.player.speed) / this.player.topSpeed), true);
      sound.setSkid(this.player.drifting);
    }
  }

  // Advance a car's lap count from its movement along the centreline.
  updateProgress(car, dt) {
    const near = this.track.nearestIndex(car.x, car.y, car.hint);
    car.hint = near.index;
    let delta = near.index - car.lastIndex;
    const total = this.track.samples.length;
    if (delta > total / 2) delta -= total;
    if (delta < -total / 2) delta += total;
    car.lastIndex = near.index;
    car.progressIndex = (car.progressIndex ?? 0) + delta;
    car.progress = car.progressIndex / total;
    car.totalDistance += Math.abs(car.speed) * dt;
  }

  checkLap(car) {
    const lap = Math.floor(car.progress) + 1;
    if (car.isPlayer && lap > car.lap && lap <= GAME.laps + 1) {
      const lapTime = this.raceTime - this.lapStart;
      if (car.lap >= 1 && lapTime > 5) {
        if (this.bestLap === 0 || lapTime < this.bestLap) this.bestLap = lapTime;
        if (lap <= GAME.laps) this.showMessage(lap === GAME.laps ? 'FINAL LAP!' : `LAP ${lap}`, 1.4);
      }
      this.lapStart = this.raceTime;
    }
    car.lap = Math.max(car.lap, lap);
  }

  finishCar(car) {
    car.finished = true;
    car.finishTime = this.raceTime;
    if (car.isPlayer) this.showMessage('FINISH!', 1.5);
  }

  endRace(sound) {
    this.phase = 'finished';
    // Rivals still out there get a projected finish so the table is complete.
    const standings = [...this.cars].sort((a, b) => b.progress - a.progress);
    this.playerWon = standings[0] === this.player;
    for (const car of this.cars) {
      if (!car.finished) {
        const remaining = Math.max(0, (GAME.laps - car.progress) * this.track.length);
        const pace = Math.max(240, Math.abs(car.speed) || 380);
        car.finishTime = this.raceTime + remaining / pace;
        car.finished = true;
      }
    }
    if (sound) {
      sound.setEngine(0, false);
      sound.setSkid(false);
      if (this.playerWon) sound.fanfare();
    }
  }

  showMessage(text, seconds) {
    this.message = text;
    this.messageTimer = seconds;
  }

  spawnDust(dt) {
    for (const car of this.cars) {
      if (car.offTrack && Math.abs(car.speed) > 80 && Math.random() < 0.5) {
        this.particles.push({
          x: car.x - Math.cos(car.angle) * 22 + (Math.random() - 0.5) * 18,
          y: car.y - Math.sin(car.angle) * 22 + (Math.random() - 0.5) * 18,
          vx: (Math.random() - 0.5) * 30,
          vy: (Math.random() - 0.5) * 30,
          life: 0.7,
          maxLife: 0.7,
          size: 5 + Math.random() * 7,
          color: '#d9b380',
        });
      }
      if (car.boostTimer > 0 && Math.random() < 0.6) {
        this.particles.push({
          x: car.x - Math.cos(car.angle) * 28,
          y: car.y - Math.sin(car.angle) * 28,
          vx: -Math.cos(car.angle) * 60,
          vy: -Math.sin(car.angle) * 60,
          life: 0.35,
          maxLife: 0.35,
          size: 4 + Math.random() * 4,
          color: '#40e0ff',
        });
      }
    }
  }

  // Deterministic scenes for screenshots: ?shot=start | play | end (and &seed=).
  applyShot(shot) {
    if (shot === 'start') {
      this.placeOnGrid();
      this.phase = 'countdown';
      this.countdownT = 0.2;
      this.countdownValue = '3';
      return true;
    }
    if (shot === 'play') {
      this.placeOnGrid();
      // Mid-race on the long start straight, just before the first boost pad: lap 2,
      // the field strung out at full speed so every car reads clearly.
      const spots = [0.062, 0.07, 0.054, 0.047];
      const laps = [2, 2, 2, 2];
      this.cars.forEach((car, i) => {
        const spot = this.track.pointAt(spots[i]);
        const off = (i % 2 === 0 ? -24 : 24) + (i === 0 ? 0 : (i - 1) * 6);
        car.x = spot.x - Math.sin(spot.angle) * off;
        car.y = spot.y + Math.cos(spot.angle) * off;
        car.angle = spot.angle + (Math.random() - 0.5) * 0.06;
        car.speed = 430 + (3 - i) * 22;
        car.hint = spot.index;
        car.lastIndex = spot.index;
        car.progressIndex = (laps[i] - 1 + spots[i]) * this.track.samples.length;
        car.progress = laps[i] - 1 + spots[i];
        car.lap = laps[i];
      });
      // Player second, closing on the leader down the straight.
      const p = this.player;
      p.speed = 462;
      this.raceTime = 62.418;
      this.lapTime = 28.104;
      this.bestLap = 27.936;
      this.lapStart = 34.314;
      this.phase = 'racing';
      return true;
    }
    if (shot === 'end') {
      this.placeOnGrid();
      const times = [151.42, 153.08, 154.91, 158.37];
      const order = [0, 1, 2, 3];
      order.forEach((carIndex, place) => {
        const car = this.cars[carIndex];
        car.finished = true;
        car.finishTime = times[place];
        car.lap = GAME.laps + 1;
        car.progress = GAME.laps;
      });
      this.raceTime = 151.42;
      this.lapTime = 0;
      this.bestLap = 29.836;
      this.phase = 'finished';
      this.playerWon = true;
      return true;
    }
    return false;
  }
}
