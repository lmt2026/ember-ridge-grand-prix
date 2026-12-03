// Screenshot scenes: the URL query picks a staged moment of the race so the
// maker's screenshots are real renders of the game's own code, taken the same way
// every time. ?shot=start shows the grid at the countdown, ?shot=play a mid-race
// fight through the infield, ?shot=end the results table. &seed= sets the desert.

import { Race } from './game.js';

export function readShot() {
  const params = new URLSearchParams(window.location.search);
  return {
    shot: params.get('shot'),
    seed: Number(params.get('seed') || 7),
  };
}

export function stageShot(race, shot, seed) {
  if (!shot) return false;
  return race.applyShot(shot);
}
