// BECAK TURBO — boot, fixed-timestep loop, state machine glue.
// Simulation steps at a fixed 60 Hz regardless of display refresh;
// rendering interpolates nothing and simply draws the latest state.

import { createRace, stepRace, startCountdown, FIXED_DT } from './sim.js';
import { render, W, H } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get('seed') || '1', 10) || 1;
const shot = params.get('shot');

let state = createRace(seed);
if (shot) applyShot(state, shot);

const input = createInput(canvas);
const audio = createAudio();
let paused = false;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

function announce() {
  const p = state.player;
  status.textContent = state.phase === 'finished'
    ? `Finished ${p.position} of 8`
    : `Position ${p.position} of 8, lap ${p.lap} of 3, turbo ${Math.round(p.turbo)} percent`;
}

function restart() {
  state = createRace(seed);
  paused = false;
  announce();
}

let last = performance.now();
let accumulator = 0;
let announceTimer = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(0.25, (now - last) / 1000);
  last = now;

  if (!shot) {
    if (input.wasPressed('KeyM')) audio.toggleMute();
    if (input.wasPressed('KeyP') && state.phase === 'race') paused = !paused;
    if (input.wasPressed('KeyR')) restart();
    if (state.phase === 'grid' && (input.wasPressed('Enter') || input.wasPressed('Space') || input.anyTap())) {
      audio.unlock();
      startCountdown(state);
      input.clearPressed();
    } else if (state.phase === 'finished' && input.wasPressed('Enter')) {
      restart();
    }
    if (!paused) {
      accumulator += elapsed;
      let steps = 0;
      while (accumulator >= FIXED_DT && steps < 8) {
        stepRace(state, input.read(), FIXED_DT);
        accumulator -= FIXED_DT;
        steps++;
      }
      if (steps === 8) accumulator = 0;
      for (const event of state.events.splice(0)) audio.event(event.type);
      audio.engine(state.player.speed / 46, state.player.burning || state.player.boostTimer > 0);
    }
    announceTimer -= elapsed;
    if (announceTimer <= 0) {
      announceTimer = 1.5;
      announce();
    }
  }

  // Letterbox the 1280x800 stage into the window.
  const scale = Math.min(canvas.width / W, canvas.height / H);
  const ox = (canvas.width - W * scale) / 2;
  const oy = (canvas.height - H * scale) / 2;
  ctx.fillStyle = '#0d0620';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();
  render(ctx, state, { paused });
  ctx.restore();
}

announce();
requestAnimationFrame(frame);
