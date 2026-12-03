// Everything the player sees: the desert, the asphalt, the kerbs, the cars and the
// whole interface — lap counter, speed, position, timer and minimap — drawn on one
// canvas, so a screenshot always shows the complete game.

import { GAME, KMH_PER_UNIT, BOOST_PADS, PALETTE } from './config.js';

// Deterministic decoration: the same seed always grows the same desert.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.decor = [];
    this.speckles = [];
    this.asphaltSpecks = [];
    this.viewHeight = 980;
  }

  resize(w, h) {
    this.canvas.width = w;
    this.canvas.height = h;
  }

  buildDecor(track, seed) {
    const rand = mulberry32(seed);
    this.decor = [];
    const kinds = ['cactus', 'rock', 'dune', 'mesa'];
    const counts = { cactus: 46, rock: 60, dune: 26, mesa: 6 };
    for (const kind of kinds) {
      for (let i = 0; i < counts[kind]; i++) {
        const x = rand() * 3200;
        const y = rand() * 2200;
        const clearance = kind === 'mesa' ? track.halfWidth + 260 : track.halfWidth + 60;
        const near = track.nearestIndex(x, y, 0);
        if (near.distance < clearance) continue;
        this.decor.push({
          kind, x, y,
          s: (kind === 'mesa' ? 1.5 : 0.7) + rand() * 0.9,
          r: rand() * Math.PI * 2,
          flower: kind === 'cactus' && rand() < 0.3,
        });
      }
    }
    // Sand speckles: a fixed seeded scatter so the desert floor is never flat.
    const speckRand = mulberry32(seed + 101);
    this.speckles = [];
    for (let i = 0; i < 420; i++) {
      this.speckles.push({
        x: speckRand() * 3200,
        y: speckRand() * 2200,
        r: 1.5 + speckRand() * 2,
        light: speckRand() < 0.4,
        a: 0.06 + speckRand() * 0.08,
      });
    }
    // Asphalt grain: seeded flecks laid along the road, fixed for the seed.
    const aspRand = mulberry32(seed + 7);
    this.asphaltSpecks = [];
    for (let i = 0; i < 240; i++) {
      const p = track.pointAt(aspRand());
      const lat = (aspRand() * 2 - 1) * (track.halfWidth - 16);
      this.asphaltSpecks.push({
        x: p.x - Math.sin(p.angle) * lat,
        y: p.y + Math.cos(p.angle) * lat,
        angle: p.angle,
        rx: 2 + aspRand() * 4,
        ry: 1 + aspRand() * 2,
        light: aspRand() < 0.35,
        a: 0.05 + aspRand() * 0.07,
      });
    }
  }

  draw(state) {
    const { ctx, canvas } = this;
    const { track, cars, player, phase, raceTime } = state;
    const scale = canvas.height / this.viewHeight;
    const camX = player.x;
    const camY = player.y;
    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Warm desert backdrop, fixed to the camera so the horizon never ends.
    const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
    bg.addColorStop(0, PALETTE.sandTop);
    bg.addColorStop(0.55, PALETTE.sandMid);
    bg.addColorStop(1, PALETTE.sandLow);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // A soft warm vignette pulls the eye to the cars at the centre.
    const vig = ctx.createRadialGradient(
      canvas.width / 2, canvas.height / 2, Math.min(canvas.width, canvas.height) * 0.42,
      canvas.width / 2, canvas.height / 2, Math.max(canvas.width, canvas.height) * 0.75,
    );
    vig.addColorStop(0, 'rgba(90, 30, 0, 0)');
    vig.addColorStop(1, 'rgba(90, 30, 0, 0.14)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(scale, scale);
    ctx.translate(-camX, -camY);

    this.drawSand(ctx, camX, camY);
    this.drawTrack(ctx, track, state);
    this.drawSkids(ctx, cars);
    this.drawDecor(ctx, camX, camY);
    this.drawParticles(ctx, state.particles);
    for (const car of [...cars].sort((a, b) => a.y - b.y)) this.drawCar(ctx, car, state.time);

    ctx.restore();
    this.drawHud(ctx, state);
    if (phase === 'title') this.drawTitle(ctx, state);
    if (phase === 'countdown') this.drawCountdown(ctx, state);
    if (phase === 'finished') this.drawResults(ctx, state);
    if (phase === 'paused') this.drawPaused(ctx);
  }

  drawSand(ctx, camX, camY) {
    // Soft dune bands drifting across the sand, in two tones for depth.
    ctx.lineCap = 'round';
    for (let layer = 0; layer < 2; layer++) {
      const dark = layer === 0;
      ctx.strokeStyle = dark ? 'rgba(120, 70, 25, 0.10)' : 'rgba(255, 220, 160, 0.10)';
      ctx.lineWidth = dark ? 34 : 16;
      for (let i = 0; i < 10; i++) {
        const base = dark ? 0 : 130;
        const y = Math.round((camY - 700 + i * 260 + base) / 260) * 260 + ((i * (dark ? 137 : 197)) % 260);
        ctx.beginPath();
        ctx.moveTo(camX - 1100, y);
        ctx.bezierCurveTo(camX - 400, y + 60, camX + 300, y - 60, camX + 1100, y + 20);
        ctx.stroke();
      }
    }
    // Seeded sand speckles so the floor reads as ground, not a flat fill.
    const view = 1100;
    for (const s of this.speckles) {
      if (Math.abs(s.x - camX) > view || Math.abs(s.y - camY) > view) continue;
      ctx.fillStyle = s.light ? `rgba(255, 225, 170, ${s.a})` : `rgba(110, 60, 20, ${s.a})`;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, s.r, s.r * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // A polyline through the centreline samples, shifted sideways by `offset`.
  offsetPath(ctx, track, offset) {
    ctx.beginPath();
    track.samples.forEach((s, i) => {
      const x = s.x - Math.sin(s.angle) * offset;
      const y = s.y + Math.cos(s.angle) * offset;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
  }

  drawTrack(ctx, track, state) {
    const half = track.halfWidth;
    // Asphalt ribbon.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    track.samples.forEach((s, i) => (i === 0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y)));
    ctx.closePath();
    ctx.strokeStyle = '#3a3f4a';
    ctx.lineWidth = half * 2;
    ctx.stroke();
    // Lighter inner asphalt so the road reads at a glance.
    ctx.strokeStyle = '#454b58';
    ctx.lineWidth = half * 2 - 16;
    ctx.stroke();
    // Asphalt grain.
    for (const s of this.asphaltSpecks) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = s.light ? `rgba(255, 255, 255, ${s.a})` : `rgba(10, 10, 16, ${s.a})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, s.rx, s.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Tyre-wear darkening where the wheels run, either side of the centre.
    for (const off of [-16, 16]) {
      this.offsetPath(ctx, track, off);
      ctx.strokeStyle = 'rgba(18, 18, 26, 0.15)';
      ctx.lineWidth = 10;
      ctx.stroke();
    }
    // Solid white edge lines so the road edge never gets lost in the sand.
    for (const off of [-(half - 4), half - 4]) {
      this.offsetPath(ctx, track, off);
      ctx.strokeStyle = 'rgba(245, 240, 230, 0.9)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    // Red/white kerb blocks on both edges of the bends.
    for (let i = 0; i < track.samples.length; i += 2) {
      const bend = Math.abs(track.bendAhead(i, 18));
      if (bend < 0.12) continue;
      const s = track.samples[i];
      ctx.fillStyle = (Math.floor(i / 2) % 2) === 0 ? '#e23b2e' : '#f5f0e6';
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);
        ctx.fillRect(-14, side * (half - 3) - 5, 28, 10);
        ctx.restore();
      }
    }
    // Centre dashes.
    ctx.strokeStyle = 'rgba(245, 240, 230, 0.85)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 30]);
    ctx.beginPath();
    track.samples.forEach((s, i) => (i === 0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y)));
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    // Start/finish: a chequered band across the road at the line, with white
    // borders so it reads as a line, not a patch.
    const s0 = track.samples[0];
    const nx = -Math.sin(s0.angle);
    const ny = Math.cos(s0.angle);
    const ux = Math.cos(s0.angle);
    const uy = Math.sin(s0.angle);
    for (let r = -3; r < 2; r++) {
      for (let c = -6; c < 6; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#f5f0e6';
        const px = s0.x + ux * r * 14 + nx * c * 10;
        const py = s0.y + uy * r * 14 + ny * c * 10;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(s0.angle);
        ctx.fillRect(-7, -5, 14, 10);
        ctx.restore();
      }
    }
    ctx.fillStyle = '#f5f0e6';
    for (const end of [-42, 42]) {
      ctx.save();
      ctx.translate(s0.x + ux * end, s0.y + uy * end);
      ctx.rotate(s0.angle);
      ctx.fillRect(-half - 2, -2, (half + 2) * 2, 4);
      ctx.restore();
    }
    // Boost pads: glowing chevrons on the racing line, with a short pulse.
    // The pulse phase is quantised to 0.2 s steps so a screenshot retaken at
    // the same moment renders the same frame.
    const tq = Math.floor(state.time * 5) / 5;
    const pulse = 0.72 + 0.28 * Math.sin(tq * Math.PI * 2);
    for (const pad of BOOST_PADS) {
      const p = track.pointAt(pad.progress);
      const px = p.x - Math.sin(p.angle) * pad.offset;
      const py = p.y + Math.cos(p.angle) * pad.offset;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(p.angle);
      ctx.fillStyle = 'rgba(8, 40, 52, 0.55)';
      ctx.beginPath();
      ctx.roundRect(-34, -24, 68, 48, 10);
      ctx.fill();
      ctx.strokeStyle = `rgba(64, 224, 255, ${0.25 + 0.55 * pulse})`;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.shadowColor = 'rgba(64, 224, 255, 0.9)';
      ctx.shadowBlur = 10 * pulse;
      ctx.strokeStyle = `rgba(120, 235, 255, ${pulse})`;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let k = -1; k <= 1; k++) {
        const cx = k * 20 - 4;
        ctx.beginPath();
        ctx.moveTo(cx - 6, -12);
        ctx.lineTo(cx + 6, 0);
        ctx.lineTo(cx - 6, 12);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawSkids(ctx, cars) {
    for (const car of cars) {
      for (const m of car.skidMarks) {
        ctx.save();
        ctx.globalAlpha = m.life * 0.5;
        ctx.translate(m.x, m.y);
        ctx.rotate(m.angle);
        ctx.fillStyle = '#1c1c22';
        ctx.fillRect(-16, -12, 30, 4);
        ctx.fillRect(-16, 8, 30, 4);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawDecor(ctx, camX, camY) {
    const view = 1100;
    for (const d of this.decor) {
      if (Math.abs(d.x - camX) > view || Math.abs(d.y - camY) > view) continue;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.r);
      ctx.scale(d.s, d.s);
      if (d.kind === 'cactus') {
        // Soft ground shadow, then the arms, a pale highlight and a flower.
        ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
        ctx.beginPath();
        ctx.ellipse(2, 16, 16, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#2f7d32';
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 14);
        ctx.lineTo(0, -22);
        ctx.moveTo(0, -2);
        ctx.lineTo(-13, -2);
        ctx.lineTo(-13, -14);
        ctx.moveTo(0, -8);
        ctx.lineTo(13, -8);
        ctx.lineTo(13, -18);
        ctx.stroke();
        ctx.strokeStyle = '#57a75a';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(0, 14);
        ctx.lineTo(0, -22);
        ctx.stroke();
        if (d.flower) {
          ctx.fillStyle = PALETTE.cactusFlower;
          ctx.beginPath();
          ctx.arc(-13, -17, 3, 0, Math.PI * 2);
          ctx.arc(13, -21, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (d.kind === 'rock') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
        ctx.beginPath();
        ctx.ellipse(2, 10, 18, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8d7d6b';
        ctx.beginPath();
        ctx.moveTo(-16, 8);
        ctx.lineTo(-8, -12);
        ctx.lineTo(10, -10);
        ctx.lineTo(18, 8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        ctx.beginPath();
        ctx.moveTo(-16, 8);
        ctx.lineTo(18, 8);
        ctx.lineTo(10, 2);
        ctx.lineTo(-10, 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.beginPath();
        ctx.moveTo(-8, -12);
        ctx.lineTo(10, -10);
        ctx.lineTo(4, 0);
        ctx.closePath();
        ctx.fill();
      } else if (d.kind === 'mesa') {
        // A flat-topped desert mesa: shadow, strata bands, a pale cap.
        ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
        ctx.beginPath();
        ctx.ellipse(0, 12, 72, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.mesa;
        ctx.beginPath();
        ctx.moveTo(-48, 10);
        ctx.lineTo(-38, -22);
        ctx.lineTo(38, -22);
        ctx.lineTo(48, 10);
        ctx.closePath();
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = 'rgba(120, 60, 25, 0.35)';
        ctx.fillRect(-48, -14, 96, 4);
        ctx.fillRect(-48, -4, 96, 4);
        ctx.fillStyle = 'rgba(255, 220, 160, 0.2)';
        ctx.fillRect(-48, -22, 96, 3);
        ctx.restore();
        ctx.fillStyle = PALETTE.mesaTop;
        ctx.fillRect(-38, -26, 76, 5);
      } else {
        // Dune: a darker base with a sunlit top arc.
        ctx.fillStyle = 'rgba(190, 130, 70, 0.4)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 90, 26, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 220, 160, 0.22)';
        ctx.beginPath();
        ctx.ellipse(0, -6, 70, 16, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawParticles(ctx, particles) {
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.55;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 + (1 - p.life / p.maxLife) * 2), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawCar(ctx, car, time) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // The player's car wears a warm halo so EMBER-7 reads at a glance.
    if (car.isPlayer) {
      const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 46);
      glow.addColorStop(0, 'rgba(255, 122, 42, 0.45)');
      glow.addColorStop(1, 'rgba(255, 122, 42, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 46, 0, Math.PI * 2);
      ctx.fill();
    }
    // Soft shadow under the car.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 27, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    // Four tyres, slightly proud of the body.
    ctx.fillStyle = '#14141a';
    for (const [wx, wy] of [[15, -13], [15, 13], [-15, -13], [-15, 13]]) {
      ctx.beginPath();
      ctx.roundRect(wx - 7, wy - 3.5, 14, 7, 3);
      ctx.fill();
    }
    // Body: a tapered nose, a rounded tail, a dark outline.
    ctx.beginPath();
    ctx.moveTo(-25, -11);
    ctx.lineTo(12, -12);
    ctx.quadraticCurveTo(22, -11, 26, -6);
    ctx.quadraticCurveTo(28, 0, 26, 6);
    ctx.quadraticCurveTo(22, 11, 12, 12);
    ctx.lineTo(-25, 11);
    ctx.quadraticCurveTo(-28, 0, -25, -11);
    ctx.closePath();
    ctx.fillStyle = car.color;
    ctx.fill();
    ctx.strokeStyle = car.dark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Nose stripe and headlights.
    ctx.fillStyle = car.accent;
    ctx.fillRect(14, -2.5, 10, 5);
    ctx.fillStyle = '#fff6c9';
    ctx.fillRect(24, -8, 3, 4);
    ctx.fillRect(24, 4, 3, 4);
    ctx.fillStyle = 'rgba(255, 246, 201, 0.5)';
    ctx.beginPath();
    ctx.arc(29, -6, 3, 0, Math.PI * 2);
    ctx.arc(29, 6, 3, 0, Math.PI * 2);
    ctx.fill();
    // Taillights.
    ctx.fillStyle = '#ff2e2e';
    ctx.fillRect(-26, -9, 2, 4);
    ctx.fillRect(-26, 5, 2, 4);
    // Windshield: dark glass with a pale sheen.
    ctx.fillStyle = '#182634';
    ctx.beginPath();
    ctx.moveTo(2, -8);
    ctx.lineTo(13, -6);
    ctx.lineTo(13, 6);
    ctx.lineTo(2, 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(4, -6);
    ctx.lineTo(11, -4.5);
    ctx.stroke();
    // Roof panel with the racing number.
    ctx.fillStyle = car.dark;
    ctx.beginPath();
    ctx.roundRect(-13, -8, 13, 16, 4);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '900 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(car.name.split('-')[1] || '', -6.5, 0.5);
    // Rear wing with endplates.
    ctx.fillStyle = car.dark;
    ctx.fillRect(-28, -14, 4, 28);
    ctx.fillRect(-29, -15, 6, 2);
    ctx.fillRect(-29, 13, 6, 2);
    // Boost flame.
    if (car.boostTimer > 0) {
      const flick = 14 + Math.sin(time * 40) * 6;
      ctx.fillStyle = 'rgba(64, 224, 255, 0.9)';
      ctx.beginPath();
      ctx.moveTo(-28, -6);
      ctx.lineTo(-28 - flick, 0);
      ctx.lineTo(-28, 6);
      ctx.closePath();
      ctx.fill();
    }
    // Name tag on a dark pill, with a gold marker over the player's car.
    ctx.rotate(-car.angle);
    ctx.font = 'bold 11px sans-serif';
    const w = ctx.measureText(car.name).width;
    ctx.fillStyle = 'rgba(10, 10, 14, 0.7)';
    ctx.beginPath();
    ctx.roundRect(-w / 2 - 6, -38, w + 12, 16, 8);
    ctx.fill();
    if (car.isPlayer) {
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(-5, -42);
      ctx.lineTo(5, -42);
      ctx.lineTo(0, -36);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(car.name, 0, -29.5);
    ctx.restore();
  }

  // ---- interface ----

  drawHud(ctx, state) {
    const { canvas } = this;
    const { player, cars, raceTime, phase } = state;
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    // Top-left: lap counter, big enough to read at a glance.
    this.panel(ctx, 18, 16, 210, 86);
    ctx.fillStyle = '#fff';
    ctx.font = '900 34px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${Math.min(player.lap, GAME.laps)}/${GAME.laps}`, 34, 52);
    ctx.fillStyle = '#ffd23e';
    ctx.font = '700 15px sans-serif';
    ctx.letterSpacing = '1px';
    ctx.fillText(`LAP TIME ${fmtTime(state.lapTime)}`, 34, 80);
    ctx.letterSpacing = '0px';
    // Top-centre: position in the field.
    const pos = this.positionOf(player, cars);
    this.panel(ctx, canvas.width / 2 - 80, 16, 160, 64);
    ctx.fillStyle = '#fff';
    ctx.font = '900 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${pos}${ordinal(pos)}`, canvas.width / 2, 48);
    ctx.fillStyle = '#ffd23e';
    ctx.font = '700 13px sans-serif';
    ctx.letterSpacing = '1px';
    ctx.fillText(`OF ${cars.length}`, canvas.width / 2, 68);
    ctx.letterSpacing = '0px';
    // Top-right: race clock and best lap.
    this.panel(ctx, canvas.width - 228, 16, 210, 86);
    ctx.fillStyle = '#fff';
    ctx.font = '900 26px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(fmtTime(raceTime), canvas.width - 34, 48);
    ctx.fillStyle = '#9fd8ff';
    ctx.font = '700 15px sans-serif';
    ctx.fillText(state.bestLap > 0 ? `BEST ${fmtTime(state.bestLap)}` : 'BEST --:--.---', canvas.width - 34, 76);
    // Bottom-right: speed, huge, coloured by speed, with a speed bar.
    const kmh = Math.round(Math.abs(player.speed) * KMH_PER_UNIT);
    let speedColor = PALETTE.speedLow;
    if (player.boostTimer > 0) speedColor = PALETTE.boostCyan;
    else if (kmh >= 280) speedColor = PALETTE.speedMax;
    else if (kmh >= 200) speedColor = PALETTE.speedHigh;
    else if (kmh >= 120) speedColor = PALETTE.speedMid;
    ctx.textAlign = 'right';
    ctx.fillStyle = speedColor;
    ctx.font = '900 64px sans-serif';
    ctx.fillText(String(kmh), canvas.width - 88, canvas.height - 44);
    ctx.fillStyle = '#ffd23e';
    ctx.font = '900 20px sans-serif';
    ctx.fillText('km/h', canvas.width - 30, canvas.height - 44);
    const barW = 150;
    const barX = canvas.width - 88 - barW;
    const barY = canvas.height - 30;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, 6, 3);
    ctx.fill();
    ctx.fillStyle = speedColor;
    ctx.beginPath();
    ctx.roundRect(barX, barY, Math.max(4, barW * Math.min(1, kmh / 360)), 6, 3);
    ctx.fill();
    if (player.offTrack) {
      ctx.font = '900 18px sans-serif';
      const t = 'OFF TRACK';
      const tw = ctx.measureText(t).width;
      ctx.fillStyle = 'rgba(20, 8, 4, 0.65)';
      ctx.beginPath();
      ctx.roundRect(canvas.width - 30 - tw - 24, canvas.height - 140, tw + 24, 28, 9);
      ctx.fill();
      ctx.fillStyle = '#ff7a59';
      ctx.textAlign = 'right';
      ctx.fillText(t, canvas.width - 42, canvas.height - 121);
    }
    if (state.message) {
      ctx.fillStyle = '#ffd23e';
      ctx.font = '900 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(state.message, canvas.width / 2, 150);
    }
    this.drawMinimap(ctx, state);
    // Controls hint, on a quiet pill at the bottom edge.
    const hint = 'Arrows / WASD drive · R restart · P pause · M mute';
    ctx.font = '600 13px sans-serif';
    const hw = ctx.measureText(hint).width;
    ctx.fillStyle = 'rgba(12, 12, 18, 0.45)';
    ctx.beginPath();
    ctx.roundRect(12, canvas.height - 30, hw + 16, 22, 11);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.textAlign = 'left';
    ctx.fillText(hint, 20, canvas.height - 14);
    ctx.restore();
  }

  panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(12, 12, 18, 0.6)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // A faint top highlight lifts the panel off the desert.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.moveTo(x + 12, y + 0.5);
    ctx.lineTo(x + w - 12, y + 0.5);
    ctx.stroke();
  }

  positionOf(player, cars) {
    const sorted = [...cars].sort((a, b) => b.progress - a.progress);
    return sorted.indexOf(player) + 1;
  }

  drawMinimap(ctx, state) {
    const { canvas } = this;
    const w = 190;
    const h = 132;
    const x = 18;
    const y = canvas.height - h - 16;
    this.panel(ctx, x, y, w, h);
    const sx = w / 3200;
    const sy = h / 2200;
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    state.track.samples.forEach((s, i) => (i === 0 ? ctx.moveTo(s.x * sx, s.y * sy) : ctx.lineTo(s.x * sx, s.y * sy)));
    ctx.closePath();
    ctx.strokeStyle = '#f5f0e6';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = '#3a3f4a';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    // Start line tick on the minimap.
    const s0 = state.track.samples[0];
    ctx.fillStyle = '#fff';
    ctx.fillRect(s0.x * sx - 3, s0.y * sy - 3, 6, 6);
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1;
    ctx.strokeRect(s0.x * sx - 3, s0.y * sy - 3, 6, 6);
    for (const car of state.cars) {
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(car.x * sx, car.y * sy, car.isPlayer ? 6.5 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawTitle(ctx, state) {
    const { canvas } = this;
    ctx.save();
    ctx.fillStyle = 'rgba(20, 8, 4, 0.55)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = '900 64px sans-serif';
    ctx.fillText('EMBER RIDGE', canvas.width / 2, 210);
    ctx.fillStyle = '#fff';
    ctx.font = '900 64px sans-serif';
    ctx.fillText('GRAND PRIX', canvas.width / 2, 280);
    ctx.fillStyle = '#ffb08a';
    ctx.font = '600 20px sans-serif';
    ctx.fillText('3 laps · 4 cars · one sunset desert circuit — brake early, drift the hairpin, mind the boost pads', canvas.width / 2, 330);
    ctx.fillStyle = '#fff';
    ctx.font = '900 28px sans-serif';
    ctx.fillText('PRESS ENTER TO RACE', canvas.width / 2, 420);
    ctx.font = '600 16px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('Arrows / WASD — drive · Space — brake · R — restart · M — mute', canvas.width / 2, 462);
    ctx.fillText('You are EMBER-7, the orange car. Beat AZURE-3, VIOLET-9 and LIME-5.', canvas.width / 2, 492);
    ctx.restore();
  }

  drawCountdown(ctx, state) {
    const { canvas } = this;
    const n = state.countdownValue;
    ctx.save();
    const cx = canvas.width / 2;
    const cy = canvas.height / 2 - 40;
    const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 170);
    glow.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 170, cy - 170, 340, 340);
    ctx.textAlign = 'center';
    ctx.fillStyle = n === 'GO!' ? '#7ddb29' : '#ffd23e';
    ctx.font = '900 120px sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 18;
    ctx.fillText(n, cx, cy);
    ctx.restore();
  }

  drawResults(ctx, state) {
    const { canvas } = this;
    const rows = [...state.cars].sort((a, b) => (a.finishTime || Infinity) - (b.finishTime || Infinity));
    ctx.save();
    ctx.fillStyle = 'rgba(12, 8, 4, 0.62)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const w = 560;
    const h = 142 + rows.length * 48;
    const x = (canvas.width - w) / 2;
    const y = (canvas.height - h) / 2 - 20;
    this.panel(ctx, x, y, w, h);
    ctx.textAlign = 'center';
    const title = state.playerWon ? 'YOU WIN THE GRAND PRIX!' : 'RACE OVER';
    ctx.fillStyle = '#ffd23e';
    ctx.font = '900 38px sans-serif';
    ctx.fillText(title, canvas.width / 2, y + 58);
    if (state.playerWon) {
      // Gold stars flanking the win line.
      const tw = ctx.measureText(title).width;
      ctx.font = '900 26px sans-serif';
      ctx.fillText('★', canvas.width / 2 - tw / 2 - 30, y + 58);
      ctx.fillText('★', canvas.width / 2 + tw / 2 + 30, y + 58);
    }
    ctx.font = '600 16px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(`Ember Ridge · ${GAME.laps} laps · total ${fmtTime(state.raceTime)}`, canvas.width / 2, y + 86);
    rows.forEach((car, i) => {
      const ry = y + 112 + i * 48;
      ctx.textAlign = 'left';
      ctx.fillStyle = car.isPlayer ? '#ffd23e' : '#fff';
      ctx.font = '900 22px sans-serif';
      ctx.fillText(`${i + 1}${ordinal(i + 1)}`, x + 28, ry);
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(x + 108, ry - 7, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(car.name, x + 128, ry);
      ctx.textAlign = 'right';
      ctx.fillText(car.finishTime ? fmtTime(car.finishTime) : 'DNF', x + w - 28, ry);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '700 18px sans-serif';
    ctx.fillText('Press R to race again', canvas.width / 2, y + h - 16);
    ctx.restore();
  }

  drawPaused(ctx) {
    const { canvas } = this;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 10, 14, 0.5)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '900 44px sans-serif';
    ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
    ctx.font = '600 18px sans-serif';
    ctx.fillText('Press P to keep racing', canvas.width / 2, canvas.height / 2 + 40);
    ctx.restore();
  }
}

export function fmtTime(t) {
  if (!t || t < 0) return '0:00.000';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t % 1) * 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function ordinal(n) {
  if (n === 1) return 'st';
  if (n === 2) return 'nd';
  if (n === 3) return 'rd';
  return 'th';
}
