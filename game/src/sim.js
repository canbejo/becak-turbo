// BECAK TURBO — deterministic race simulation.
//
// Pure logic, no DOM, no wall clock: stepRace(state, input, dt) advances the
// world by one fixed step. Render reads state and never mutates it, so two
// runs with the same seed and the same inputs produce identical results.
//
// The causal mechanic: ride inside the translucent slipstream cone behind a
// rival and your TURBO meter charges; pull out and burn it to overtake.
// Burning too long overheats the little engine unless an Es Teh (iced tea)
// pickup is cooling it. Cabai Rawit (bird's-eye chili) is a fire boost,
// Kerupuk (cracker) is a one-hit shield against bumps.

import { makeRng, clamp } from './random.js';

export const SEG_LEN = 12; // metres per road segment
export const SEG_COUNT = 200;
export const TRACK_LEN = SEG_LEN * SEG_COUNT; // 2400 m
export const TOTAL_LAPS = 3;
export const RACER_COUNT = 8;
export const FIXED_DT = 1 / 60;

export const ITEMS = {
  cabai: { id: 'cabai', name: 'Cabai Rawit', sub: 'chili fire boost' },
  esteh: { id: 'esteh', name: 'Es Teh', sub: 'iced-tea coolant' },
  kerupuk: { id: 'kerupuk', name: 'Kerupuk Shield', sub: 'blocks one bump' },
};

// Track sections: [segments, curve, hillDelta]. Curve > 0 bends right.
// The loop is a night-market circuit: start straight under the gate, a
// lantern esses, a hill past the warung stalls, a long riverside sweeper,
// then a tight market hairpin back to the finish arch.
const SECTIONS = [
  [16, 0, 0], [10, 1.2, 6], [10, -1.6, 4], [12, 0, 10], [10, 2.4, -6],
  [12, -0.8, -12], [14, 0, 0], [10, -2.8, 8], [10, 2.8, 8], [12, 0, -14],
  [10, 1.8, 4], [12, -2.2, 10], [10, 0, -8], [12, 3.4, 0], [10, -3.4, 6],
  [12, 0.6, -10], [10, -1.2, 0], [18, 0, 0],
];

export function buildTrack() {
  const segments = [];
  let y = 0;
  for (const [count, curve, hill] of SECTIONS) {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 1 : i / (count - 1);
      const ease = t * t * (3 - 2 * t);
      segments.push({ curve: curve * Math.sin(Math.PI * Math.min(1, t * 1.15)), y: y + hill * ease });
    }
    y += hill;
  }
  while (segments.length < SEG_COUNT) segments.push({ curve: 0, y });
  segments.length = SEG_COUNT;
  // Close the loop vertically so the finish meets the start smoothly.
  const drift = segments[SEG_COUNT - 1].y;
  for (let i = 0; i < SEG_COUNT; i++) segments[i].y -= (drift * i) / SEG_COUNT;
  return segments;
}

export const TRACK = buildTrack();

export function segmentAt(total) {
  const idx = Math.floor(total / SEG_LEN);
  return TRACK[((idx % SEG_COUNT) + SEG_COUNT) % SEG_COUNT];
}

export function curveAhead(total, metres) {
  return segmentAt(total + metres).curve;
}

// Minimap outline: a schematic of the circuit loop (start straight at the
// bottom, lantern esses top-left, hairpin top-right), sampled evenly by
// race progress so dots move at true relative speed. Normalised to 0..1.
export function buildMinimap() {
  const control = [
    [0.30, 0.92], [0.62, 0.92], [0.86, 0.80], [0.92, 0.55],
    [0.78, 0.38], [0.88, 0.18], [0.66, 0.06], [0.42, 0.16],
    [0.30, 0.34], [0.12, 0.30], [0.06, 0.52], [0.16, 0.74],
  ];
  const pts = [];
  for (let i = 0; i < SEG_COUNT; i++) {
    const t = (i / SEG_COUNT) * control.length;
    const a = control[Math.floor(t) % control.length];
    const b = control[(Math.floor(t) + 1) % control.length];
    const c = control[(Math.floor(t) + 2) % control.length];
    const d = control[(Math.floor(t) + control.length - 1) % control.length];
    const u = t - Math.floor(t);
    // Catmull-Rom spline through the control points.
    const spline = (p0, p1, p2, p3) => 0.5 * (
      2 * p1 + (-p0 + p2) * u
      + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u
      + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
    pts.push({
      x: clamp(spline(d[0], a[0], b[0], c[0]), 0.02, 0.98),
      y: clamp(spline(d[1], a[1], b[1], c[1]), 0.02, 0.98),
    });
  }
  return pts;
}

const RIVALS = [
  { name: 'Joko', color: '#e63b2e', canopy: '#ffd23f', skill: 36.1 },
  { name: 'Sari', color: '#ff7ab6', canopy: '#7b2ff7', skill: 35.7 },
  { name: 'Budi', color: '#2e9be6', canopy: '#ffffff', skill: 35.3 },
  { name: 'Rina', color: '#37c978', canopy: '#ff8c42', skill: 34.9 },
  { name: 'Agus', color: '#f5a623', canopy: '#1b7f79', skill: 34.5 },
  { name: 'Dewi', color: '#9b5de5', canopy: '#f15bb5', skill: 34.1 },
  { name: 'Bambang', color: '#00bbf9', canopy: '#fee440', skill: 33.7 },
];

function makeRacer(id, name, color, canopy, skill, isPlayer, rng) {
  return {
    id, name, color, canopy, skill, isPlayer,
    total: 0, x: 0, speed: 0, steerVis: 0,
    turbo: 0, heat: 0, overheated: false, burning: false,
    item: null, shield: false, coolTimer: 0, boostTimer: 0,
    slipTarget: -1, slipGap: 0, slipRate: 0,
    offroad: false, bumpCooldown: 0, pedal: rng() * 6.28,
    wobble: rng() * 6.28, laneBias: (rng() - 0.5) * 0.7,
    finished: false, finishTime: 0, position: id + 1,
    bestLap: 0, lapStart: 0, lap: 1,
  };
}

export function createRace(seed = 1) {
  const rng = makeRng(seed);
  const racers = [];
  // Grid: two columns, player starts 8th — the whole field to overtake.
  for (let i = 0; i < RACER_COUNT; i++) {
    const slot = i; // 0 = pole
    const isPlayer = slot === RACER_COUNT - 1;
    const spec = isPlayer
      ? { name: 'YOU', color: '#ffd23f', canopy: '#e63b2e', skill: 37.0 }
      : RIVALS[slot];
    const r = makeRacer(i, spec.name, spec.color, spec.canopy, spec.skill, isPlayer, rng);
    r.total = -Math.floor(slot / 2) * 7.5 - 4;
    r.x = slot % 2 === 0 ? -0.45 : 0.45;
    r.position = slot + 1;
    racers.push(r);
  }
  const pickups = [];
  const kinds = ['cabai', 'esteh', 'kerupuk'];
  for (let i = 0; i < 16; i++) {
    pickups.push({
      id: i,
      s: 140 + i * 145,
      lane: [-0.55, 0, 0.55][i % 3],
      kind: kinds[i % 3],
      active: true,
      respawn: 0,
    });
  }
  return {
    seed, rng, racers, pickups,
    phase: 'grid', // grid -> countdown -> race -> finished
    countdown: 3.2, time: 0, tick: 0,
    events: [], message: '', messageTimer: 0,
    player: racers[RACER_COUNT - 1],
  };
}

export function startCountdown(state) {
  if (state.phase === 'grid') {
    state.phase = 'countdown';
    state.countdown = 3.2;
  }
}

function pushEvent(state, type, data = {}) {
  state.events.push({ type, ...data });
  if (state.events.length > 64) state.events.shift();
}

function say(state, text) {
  state.message = text;
  state.messageTimer = 2.6;
}

export function computePositions(state) {
  const order = [...state.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.total - a.total;
  });
  order.forEach((r, i) => { r.position = i + 1; });
  return order;
}

function useItem(state, r) {
  if (!r.item || r.finished) return;
  const kind = r.item;
  r.item = null;
  if (kind === 'cabai') {
    r.boostTimer = 2.6;
    if (r.isPlayer) { say(state, 'Cabai Rawit! Fire boost!'); pushEvent(state, 'boost'); }
  } else if (kind === 'esteh') {
    r.coolTimer = 8;
    r.heat = 0;
    r.overheated = false;
    if (r.isPlayer) { say(state, 'Es Teh! Engine cooled — burn freely'); pushEvent(state, 'cool'); }
  } else if (kind === 'kerupuk') {
    r.shield = true;
    if (r.isPlayer) { say(state, 'Kerupuk Shield up!'); pushEvent(state, 'shield'); }
  }
}

function aiInput(state, r) {
  const curve = curveAhead(r.total, 55);
  const line = clamp(-curve * 0.2, -0.62, 0.62) + r.laneBias * 0.35
    + Math.sin(state.time * 0.35 + r.wobble) * 0.16;
  // Slipstream hunting: tuck in behind the racer ahead when close.
  let target = line;
  if (r.slipTarget >= 0 && r.slipGap < 34) {
    target = state.racers[r.slipTarget].x;
  } else if (!r.item) {
    for (const p of state.pickups) {
      if (!p.active) continue;
      const lapS = ((r.total % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
      let gap = p.s - lapS;
      if (gap < -TRACK_LEN / 2) gap += TRACK_LEN;
      if (gap > 0 && gap < 90) { target = p.lane; break; }
    }
  }
  const steer = clamp((target - r.x) * 2.4, -1, 1);
  const sharp = Math.abs(curveAhead(r.total, 70)) > 2.4;
  const wantTurbo = r.turbo > 62 && !sharp && !r.overheated;
  if (r.item === 'kerupuk') useItem(state, r);
  else if (r.item === 'cabai' && !sharp && r.speed > 24) useItem(state, r);
  else if (r.item === 'esteh' && r.heat > 65) useItem(state, r);
  return { steer, accel: true, brake: sharp && r.speed > 30, turbo: wantTurbo, useItem: false };
}

function stepRacer(state, r, input, dt) {
  if (r.finished) {
    r.speed = Math.max(0, r.speed - 6 * dt);
    r.total += r.speed * dt;
    return;
  }
  const seg = segmentAt(r.total);
  r.offroad = Math.abs(r.x) > 1.02;

  // --- slipstream: cone behind a rival charges turbo ---
  let bestGap = Infinity;
  let bestId = -1;
  for (const other of state.racers) {
    if (other === r || other.finished) continue;
    const gap = other.total - r.total;
    if (gap > 4 && gap < 30 && Math.abs(other.x - r.x) < 0.38 && gap < bestGap) {
      bestGap = gap;
      bestId = other.id;
    }
  }
  r.slipTarget = bestId;
  r.slipGap = bestId >= 0 ? bestGap : 0;
  r.slipRate = 0;
  if (bestId >= 0 && r.speed > 12) {
    r.slipRate = 13 + (30 - bestGap) * 0.75; // % per second, closer = faster
    const before = r.turbo;
    r.turbo = clamp(r.turbo + r.slipRate * dt, 0, 100);
    if (r.isPlayer && before < 100 && r.turbo >= 100) {
      say(state, 'TURBO FULL — pull out and hold SHIFT!');
      pushEvent(state, 'full');
    }
  }

  // --- turbo burn + heat ---
  r.burning = Boolean(input.turbo) && r.turbo > 0.5 && !r.overheated && r.speed > 8;
  if (r.burning) {
    r.turbo = Math.max(0, r.turbo - 30 * dt);
    if (r.coolTimer <= 0) r.heat = clamp(r.heat + 27 * dt, 0, 100);
    if (r.heat >= 100 && !r.overheated) {
      r.overheated = true;
      if (r.isPlayer) { say(state, 'OVERHEATED! Find an Es Teh'); pushEvent(state, 'overheat'); }
    }
  } else {
    const coolRate = r.coolTimer > 0 ? 34 : 13;
    r.heat = clamp(r.heat - coolRate * dt, 0, 100);
    if (r.overheated && r.heat < 35) r.overheated = false;
  }
  r.coolTimer = Math.max(0, r.coolTimer - dt);
  r.boostTimer = Math.max(0, r.boostTimer - dt);
  r.bumpCooldown = Math.max(0, r.bumpCooldown - dt);

  // --- speed ---
  let maxSpeed = r.skill;
  if (r.burning) maxSpeed += 8.5;
  if (r.boostTimer > 0) maxSpeed += 9.5;
  if (r.overheated) maxSpeed = Math.min(maxSpeed, 24);
  if (r.offroad) maxSpeed = Math.min(maxSpeed, 18);
  // Gentle rubber-banding keeps the pack — and the slipstream game — alive.
  if (!r.isPlayer) {
    const gapToPlayer = r.total - state.player.total;
    if (gapToPlayer > 260) maxSpeed -= 1.6;
    else if (gapToPlayer < -260) maxSpeed += 1.6;
  }
  if (input.accel) {
    const pull = 12.5 * (1 - r.speed / (maxSpeed * 1.35)) + (r.burning || r.boostTimer > 0 ? 7 : 0);
    r.speed += Math.max(1.2, pull) * dt;
  } else {
    r.speed -= 7 * dt;
  }
  if (input.brake) r.speed -= 24 * dt;
  if (r.speed > maxSpeed) r.speed = Math.max(maxSpeed, r.speed - 14 * dt);
  r.speed = clamp(r.speed, 0, 52);

  // --- steering + centrifugal push from the curve ---
  const steerPower = 1.15 + r.speed * 0.028;
  r.x += input.steer * steerPower * dt;
  r.x -= seg.curve * (r.speed / 40) * (r.speed / 40) * dt * 0.34;
  r.x = clamp(r.x, -1.75, 1.75);
  r.steerVis += (input.steer - r.steerVis) * Math.min(1, dt * 9);
  r.pedal += dt * (2 + r.speed * 0.55);

  const prevLap = Math.floor(Math.max(0, r.total) / TRACK_LEN);
  r.total += r.speed * dt;
  const newLap = Math.floor(Math.max(0, r.total) / TRACK_LEN);
  r.lap = clamp(newLap + 1, 1, TOTAL_LAPS);
  if (newLap > prevLap && r.total > 0) {
    const lapTime = state.time - r.lapStart;
    if (r.lapStart > 0 && (r.bestLap === 0 || lapTime < r.bestLap)) r.bestLap = lapTime;
    r.lapStart = state.time;
    if (r.isPlayer && newLap < TOTAL_LAPS) {
      say(state, newLap === TOTAL_LAPS - 1 ? 'FINAL LAP!' : `Lap ${newLap + 1} of ${TOTAL_LAPS}`);
      pushEvent(state, 'lap');
    }
  }

  // --- pickups ---
  if (!r.item) {
    const lapS = ((r.total % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
    for (const p of state.pickups) {
      if (!p.active) continue;
      let d = Math.abs(p.s - lapS);
      if (d > TRACK_LEN / 2) d = TRACK_LEN - d;
      if (d < 5 && Math.abs(p.lane - r.x) < 0.38) {
        p.active = false;
        p.respawn = 12;
        r.item = p.kind;
        if (r.isPlayer) {
          say(state, `${ITEMS[p.kind].name} picked up — SPACE to use`);
          pushEvent(state, 'pickup', { kind: p.kind });
        }
        break;
      }
    }
  }

  if (r.total >= TRACK_LEN * TOTAL_LAPS && !r.finished) {
    r.finished = true;
    r.finishTime = state.time;
    if (r.isPlayer) {
      state.phase = 'finished';
      pushEvent(state, 'finish');
    }
  }
}

function resolveBumps(state, dt) {
  for (let i = 0; i < state.racers.length; i++) {
    for (let j = i + 1; j < state.racers.length; j++) {
      const a = state.racers[i];
      const b = state.racers[j];
      if (a.finished || b.finished) continue;
      const gap = Math.abs(a.total - b.total);
      const dx = Math.abs(a.x - b.x);
      if (gap < 3.4 && dx < 0.44) {
        const push = (a.x <= b.x ? -1 : 1) * dt * 1.6;
        a.x = clamp(a.x + push, -1.75, 1.75);
        b.x = clamp(b.x - push, -1.75, 1.75);
        if (a.bumpCooldown <= 0 && b.bumpCooldown <= 0) {
          a.bumpCooldown = 0.9;
          b.bumpCooldown = 0.9;
          for (const [r, other] of [[a, b], [b, a]]) {
            if (r.shield) {
              r.shield = false;
              other.speed *= 0.82;
              if (r.isPlayer) { say(state, 'Kerupuk Shield blocked the bump!'); pushEvent(state, 'block'); }
            } else {
              r.speed *= 0.88;
              if (r.isPlayer) { say(state, `Bumped ${other.name}!`); pushEvent(state, 'bump'); }
            }
          }
        }
      }
    }
  }
}

export function stepRace(state, playerInput, dt = FIXED_DT) {
  state.tick++;
  if (state.messageTimer > 0) state.messageTimer -= dt;
  if (state.phase === 'grid') return state;
  if (state.phase === 'countdown') {
    const before = Math.ceil(state.countdown);
    state.countdown -= dt;
    const after = Math.ceil(state.countdown);
    if (after !== before && after > 0) pushEvent(state, 'count', { n: after });
    if (state.countdown <= 0) {
      state.phase = 'race';
      state.time = 0;
      for (const r of state.racers) r.lapStart = 0;
      say(state, 'GO! Ride a slipstream to charge TURBO');
      pushEvent(state, 'go');
    }
    return state;
  }
  state.time += dt;
  for (const p of state.pickups) {
    if (!p.active) {
      p.respawn -= dt;
      if (p.respawn <= 0) p.active = true;
    }
  }
  for (const r of state.racers) {
    const raw = r.isPlayer ? playerInput : aiInput(state, r);
    const input = {
      steer: Number.isFinite(raw.steer) ? clamp(raw.steer, -1, 1) : 0,
      accel: Boolean(raw.accel),
      brake: Boolean(raw.brake),
      turbo: Boolean(raw.turbo),
      useItem: Boolean(raw.useItem),
    };
    if (r.isPlayer && input.useItem) useItem(state, r);
    stepRacer(state, r, input, dt);
  }
  resolveBumps(state, dt);
  computePositions(state);
  return state;
}

// A competent autopilot: used by the regression tests to prove the race is
// finishable and winnable, and it plays by exactly the player's rules.
export function autopilotInput(state) {
  const r = state.player;
  const curve = curveAhead(r.total, 55);
  let target = clamp(-curve * 0.2, -0.62, 0.62);
  if (r.slipTarget >= 0 && r.turbo < 92) {
    target = state.racers[r.slipTarget].x; // stay in the cone, keep charging
  } else if (!r.item) {
    const lapS = ((r.total % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
    for (const p of state.pickups) {
      if (!p.active) continue;
      let gap = p.s - lapS;
      if (gap < -TRACK_LEN / 2) gap += TRACK_LEN;
      if (gap > 0 && gap < 110) { target = p.lane; break; }
    }
  } else if (r.turbo >= 92) {
    target = clamp(r.x + (r.x >= 0 ? -0.75 : 0.75), -0.8, 0.8); // pull out to pass
  }
  const sharp = Math.abs(curveAhead(r.total, 70)) > 2.6;
  return {
    steer: clamp((target - r.x) * 2.6, -1, 1),
    accel: true,
    brake: sharp && r.speed > 32,
    turbo: r.turbo > 55 && !sharp && !r.overheated,
    useItem:
      (r.item === 'kerupuk') ||
      (r.item === 'cabai' && !sharp && r.speed > 24) ||
      (r.item === 'esteh' && r.heat > 60),
  };
}

export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
