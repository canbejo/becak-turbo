// Deterministic screenshot states: ?shot=start|play|end&seed=1
// Each state is a real simulation state (same structures the live game
// uses), staged so the cover shot shows the causal mechanic mid-action:
// player tucked into Joko's slipstream cone, turbo at 42% and charging.

import { TRACK_LEN, TOTAL_LAPS, computePositions } from './sim.js';

export function applyShot(state, shot) {
  const player = state.player;
  if (shot === 'start') {
    state.phase = 'grid';
    state.tick = 240;
    for (const r of state.racers) r.speed = 0;
    computePositions(state);
    return state;
  }

  if (shot === 'play') {
    state.phase = 'race';
    state.time = 74.6;
    state.tick = 4476;
    const base = TRACK_LEN + 1180; // lap 2, past the warung hill
    // Two rivals ahead (POS 3/8): Joko is the slipstream target 17 m up,
    // Sari leads 64 m up. The rest chase behind.
    const layout = [
      { name: 'Sari', gap: 64, x: -0.34 },
      { name: 'Joko', gap: 17, x: 0.18 },
      { name: 'Budi', gap: -26, x: -0.5 },
      { name: 'Rina', gap: -44, x: 0.52 },
      { name: 'Agus', gap: -71, x: -0.2 },
      { name: 'Dewi', gap: -98, x: 0.3 },
      { name: 'Bambang', gap: -130, x: -0.55 },
    ];
    player.total = base;
    player.x = 0.18;
    player.speed = 33.5;
    player.turbo = 42;
    player.heat = 18;
    player.item = 'cabai';
    player.lap = 2;
    player.lapStart = 38.2;
    player.bestLap = 36.4;
    for (const spot of layout) {
      const r = state.racers.find((q) => q.name === spot.name);
      r.total = base + spot.gap;
      r.x = spot.x;
      r.speed = 33 + (spot.gap > 0 ? 1.2 : -0.6);
      r.lap = 2;
      r.turbo = 20;
    }
    const joko = state.racers.find((q) => q.name === 'Joko');
    player.slipTarget = joko.id;
    player.slipGap = 17;
    player.slipRate = 22.75;
    state.message = '';
    state.messageTimer = 0;
    computePositions(state);
    return state;
  }

  if (shot === 'end') {
    state.phase = 'finished';
    state.tick = 7200;
    const finishTotal = TRACK_LEN * TOTAL_LAPS;
    const results = [
      { name: 'YOU', time: 187.4, behind: 0 },
      { name: 'Joko', time: 189.1, behind: 58 },
      { name: 'Sari', time: 190.6, behind: 104 },
      { name: 'Budi', time: 193.2, behind: 176 },
      { name: 'Rina', time: 195.8, behind: 248 },
      { name: 'Agus', time: 198.4, behind: 322 },
      { name: 'Dewi', time: 201.9, behind: 410 },
      { name: 'Bambang', time: 205.3, behind: 496 },
    ];
    for (const row of results) {
      const r = state.racers.find((q) => q.name === row.name);
      r.total = finishTotal - row.behind + 12;
      r.x = (r.id % 3 - 1) * 0.4;
      r.speed = 0;
      r.lap = TOTAL_LAPS;
      if (row.behind < 120) {
        r.finished = true;
        r.finishTime = row.time;
      }
    }
    player.bestLap = 59.8;
    player.turbo = 18;
    computePositions(state);
    // The staged result is a win: order by the recorded finish times.
    const order = [...state.racers].sort((a, b) => {
      const ta = results.find((q) => q.name === a.name).time;
      const tb = results.find((q) => q.name === b.name).time;
      return ta - tb;
    });
    order.forEach((r, i) => { r.position = i + 1; });
    return state;
  }

  return state;
}
