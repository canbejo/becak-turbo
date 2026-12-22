[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/canbejo/becak-turbo/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/canbejo/becak-turbo/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Built for [make.fun](https://make.fun/bounty/best-kart-racer-game-20261222-1600).

# BECAK TURBO — Pasar Malam Grand Prix

A kart racer on Indonesian pedicabs (*becak*) around a night market
(*pasar malam*): lantern strings, warung food stalls, banana trees, a ferris
wheel — and one causal mechanic that runs the whole race:

**Ride inside the translucent slipstream cone behind a rival and your TURBO
meter charges. Pull out and burn it to overtake.** Burn too long and the
little engine overheats — unless you picked up an *Es Teh* (iced tea) to
cool it. You start 8th of 8 on the grid, under the Pasar Malam arch.

## The race, counted

- **8 racers** (you + Joko, Sari, Budi, Rina, Agus, Dewi, Bambang), two-column
  grid, live position (POS 3/8), lap counter, minimap and standings with gaps
- **3 laps** of a 2.4 km pseudo-3D circuit: lantern esses, warung hill,
  riverside sweeper, market hairpin, finish arch you can cross first
- **3 market items** picked up on track:
  - *Cabai Rawit* (bird's-eye chili) — fire boost
  - *Es Teh* (iced tea) — coolant: clears overheat, burn freely for 8 s
  - *Kerupuk Shield* (cracker) — blocks one bump
- **Slipstream cone + TURBO meter + heat gauge**: charging is faster the
  closer you tuck in; rivals hunt your slipstream too
- AI rivals take racing lines, grab items, burn their own turbo and
  rubber-band gently so the pack — and the slipstream game — stays alive

## Controls

| Input | Action |
|---|---|
| `←` `→` / `A` `D` | Steer |
| `↑` / `W` | Accelerate |
| `↓` / `S` | Brake |
| `Shift` | Burn turbo |
| `Space` | Use item |
| `P` / `R` / `M` | Pause / restart / mute |
| Touch / mouse | Hold left/right third to steer, middle to accelerate, two fingers = turbo, tap = item |

## Engineering

- Deterministic fixed-timestep (60 Hz) simulation in `game/src/sim.js`,
  fully separated from rendering; seeded RNG, no wall clock, no network,
  no external assets — every sprite is canvas primitives, every sound is
  synthesized WebAudio (engine hum follows speed).
- Regression tests prove the autopilot finishes 3 laps and can win from
  8th, the slipstream cone charges turbo, overheat/Es Teh and
  Kerupuk/Cabai behave, positions change, and two runs with the same seed
  are identical: `node --test tests/regression.test.mjs` (7/7 pass).
- Screenshot states are real simulation states:
  `?shot=play&seed=1` (cover: tucked into Joko's cone, turbo 42%),
  `?shot=start&seed=1`, `?shot=end&seed=1`.

## Running

Open `game/index.html` via any static server (ES modules), e.g.
`node serve.ts` then http://localhost:8080.

## Dossier

```bash
mkdir -p /tmp/out-kart && MAKEFUN_OUTPUT_DIR=/tmp/out-kart node main.ts
```

Copies `game/` + `screenshots/` to the output dir and writes `dossier.json`
via the vendored `vendor/makefun-game.ts` (unchanged from the kit).
