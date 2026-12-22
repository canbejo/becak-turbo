import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createRace, stepRace, startCountdown, autopilotInput,
  TRACK_LEN, TOTAL_LAPS, FIXED_DT,
} from '../game/src/sim.js';

function runAutopilot(seed, maxSeconds = 420) {
  const state = createRace(seed);
  startCountdown(state);
  let slipTicks = 0;
  let maxTurbo = 0;
  const positionsSeen = new Set();
  const steps = Math.floor(maxSeconds / FIXED_DT);
  for (let i = 0; i < steps; i++) {
    stepRace(state, autopilotInput(state), FIXED_DT);
    if (state.player.slipTarget >= 0) slipTicks++;
    maxTurbo = Math.max(maxTurbo, state.player.turbo);
    positionsSeen.add(state.player.position);
    if (state.phase === 'finished') break;
  }
  return { state, slipTicks, maxTurbo, positionsSeen };
}

test('autopilot finishes 3 laps and can win from 8th on the grid', () => {
  const { state } = runAutopilot(1);
  assert.equal(state.phase, 'finished');
  assert.ok(state.player.total >= TRACK_LEN * TOTAL_LAPS);
  assert.ok(state.player.finishTime > 60 && state.player.finishTime < 360,
    `finish time ${state.player.finishTime}`);
  assert.ok(state.player.position <= 3, `autopilot position ${state.player.position}`);
});

test('slipstream cone charges turbo while tucked behind a rival', () => {
  const state = createRace(7);
  state.phase = 'race';
  const player = state.player;
  const rival = state.racers[0];
  player.total = 1000;
  player.x = 0.2;
  player.speed = 32;
  rival.total = 1017;
  rival.x = 0.2;
  rival.speed = 32;
  for (const r of state.racers) {
    if (r !== player && r !== rival) { r.total = 400; r.speed = 20; }
  }
  const before = player.turbo;
  for (let i = 0; i < 120; i++) {
    // Keep the gap pinned so only the charging rule is measured.
    rival.total = player.total + 17;
    rival.x = player.x;
    rival.speed = player.speed;
    stepRace(state, { steer: 0, accel: true, brake: false, turbo: false, useItem: false }, FIXED_DT);
  }
  assert.ok(player.turbo > before + 25, `turbo charged to ${player.turbo}`);
  assert.equal(player.slipTarget, rival.id);
});

test('burning turbo overheats, Es Teh cools it back down', () => {
  const state = createRace(3);
  state.phase = 'race';
  const player = state.player;
  player.total = 500;
  player.speed = 34;
  player.turbo = 100;
  for (const r of state.racers) if (!r.isPlayer) { r.total = 100; r.speed = 10; }
  for (let i = 0; i < 60 * 6 && !player.overheated; i++) {
    player.turbo = 100;
    stepRace(state, { steer: 0, accel: true, brake: false, turbo: true, useItem: false }, FIXED_DT);
  }
  assert.equal(player.overheated, true);
  player.item = 'esteh';
  stepRace(state, { steer: 0, accel: true, brake: false, turbo: false, useItem: true }, FIXED_DT);
  assert.equal(player.overheated, false);
  assert.equal(player.heat, 0);
  assert.ok(player.coolTimer > 0);
});

test('kerupuk shield blocks a bump, cabai boosts', () => {
  const state = createRace(5);
  state.phase = 'race';
  const player = state.player;
  const rival = state.racers[0];
  player.total = 800;
  player.x = 0;
  player.speed = 30;
  player.item = 'kerupuk';
  rival.total = 830;
  rival.x = 0.1;
  rival.speed = 30;
  for (const r of state.racers) {
    if (r !== player && r !== rival) { r.total = 200; r.speed = 10; }
  }
  stepRace(state, { steer: 0, accel: true, brake: false, turbo: false, useItem: true }, FIXED_DT);
  assert.equal(player.shield, true);
  const speedBefore = player.speed;
  for (let i = 0; i < 30; i++) {
    rival.total = player.total + 1.5;
    rival.x = player.x;
    stepRace(state, { steer: 0, accel: true, brake: false, turbo: false, useItem: false }, FIXED_DT);
  }
  assert.equal(player.shield, false, 'shield consumed by the bump');
  assert.ok(player.speed >= speedBefore - 2, 'shielded player keeps speed');

  player.item = 'cabai';
  stepRace(state, { steer: 0, accel: true, brake: false, turbo: false, useItem: true }, FIXED_DT);
  assert.ok(player.boostTimer > 2);
});

test('positions change during the race and all 8 racers are tracked', () => {
  const { state, positionsSeen } = runAutopilot(11);
  assert.equal(state.racers.length, 8);
  assert.ok(positionsSeen.size >= 4, `positions seen: ${[...positionsSeen]}`);
  const positions = state.racers.map((r) => r.position).sort((a, b) => a - b);
  assert.deepEqual(positions, [1, 2, 3, 4, 5, 6, 7, 8]);
});

test('deterministic: same seed and inputs give identical results twice', () => {
  const a = runAutopilot(42);
  const b = runAutopilot(42);
  assert.equal(a.state.player.finishTime, b.state.player.finishTime);
  assert.equal(a.state.player.position, b.state.player.position);
  assert.deepEqual(
    a.state.racers.map((r) => [r.name, r.total.toFixed(6), r.position]),
    b.state.racers.map((r) => [r.name, r.total.toFixed(6), r.position]));
});

test('different seeds give different races', () => {
  const a = runAutopilot(1);
  const b = runAutopilot(99);
  assert.notEqual(a.state.player.finishTime.toFixed(3), b.state.player.finishTime.toFixed(3));
});
