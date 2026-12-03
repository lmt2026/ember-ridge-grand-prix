// Boot and the main loop: build the race, wire input and sound, run the clock at
// a fixed step and hand every frame to the renderer.

import { GAME } from './config.js';
import { Race } from './game.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundEngine } from './audio.js';
import { readShot, stageShot } from './shots.js';
import { AiDriver } from './ai.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = new Renderer(canvas);
const input = new Input();
const sound = new SoundEngine();
const { shot, seed } = readShot();
const race = new Race(seed);
renderer.buildDecor(race.track, seed);

function fit() {
  renderer.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', fit);
fit();

const staged = stageShot(race, shot, seed);
if (!staged) {
  race.placeOnGrid();
}
// In a staged scene the player car drives itself, so the shot stays a race
// instead of a car rolling to a stop with no hands on the wheel.
const playerBrain = staged && shot === 'play'
  ? new AiDriver(race.player, race.track, 0.8)
  : null;

let last = performance.now();
let paused = false;

// A handle for automated play-testing (and curious players): the race and the
// input, read-only from the console. It loads nothing and sends nothing.
// NOTE: placeOnGrid() rebuilds every car on each (re)start, so a driver bound
// once would keep steering the previous race's frozen player car. The debug
// driver therefore rebinds to the live player on every call.
const debugDriver = new AiDriver(race.player, race.track, 0.8);
window.__ember = {
  race, input, renderer,
  driver: {
    drive(dt, prog) { debugDriver.car = race.player; return debugDriver.drive(dt, prog); },
    get car() { return race.player; },
    get track() { return race.track; },
  },
};

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (input.wasPressed('m')) {
    const muted = sound.toggleMute();
    race.showMessage(muted ? 'MUTED' : 'SOUND ON', 0.8);
  }
  if (input.wasPressed('p') && race.phase === 'racing') {
    paused = true;
    race.phase = 'paused';
  } else if (input.wasPressed('p') && race.phase === 'paused') {
    paused = false;
    race.phase = 'racing';
  }
  if (input.wasPressed('r') && race.phase !== 'title') {
    paused = false;
    race.startCountdown(sound);
  }
  if (input.wasPressed('enter') && race.phase === 'title') {
    sound.unlock();
    race.startCountdown(sound);
  }
  if (input.unlocked) sound.unlock();

  if (!paused) {
    if (race.phase === 'racing' || race.phase === 'countdown') {
      if (playerBrain) {
        // placeOnGrid() rebuilds the cars on a restart; keep the brain on the live car.
        playerBrain.car = race.player;
        const cmd = playerBrain.drive(dt, race.player.progress);
        input.attract = { up: cmd.throttle > 0, down: cmd.brake > 0, steer: cmd.steer };
      }
      race.update(dt, input, sound);
    } else if (race.phase === 'title') {
      race.time += dt;
    }
  }
  if (race.phase === 'racing' || race.phase === 'countdown') {
    status.textContent = `Lap ${Math.min(race.player.lap, GAME.laps)} of ${GAME.laps}, ${Math.round(Math.abs(race.player.speed) * 0.62)} kilometres per hour`;
  }
  renderer.draw(race.state);
  input.endFrame();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
