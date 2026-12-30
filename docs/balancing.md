<!--
SPDX-FileCopyrightText: 2026 HiSch
SPDX-License-Identifier: CC-BY-SA-4.0
-->

# Balancing: target pacing

The pacing the game aims for, and what the simulation (`npm run sim`) measures
for version 1.0. All values live in `data/*.json`; change them there, run the
simulation and update this page.

## Targets

| Milestone            | Target                      | Simulated, careful play (median) |
| -------------------- | --------------------------- | -------------------------------- |
| First offspring      | 21 s                        | 21 s                             |
| Airways wave 5       | 3–5 min                     | about 3 min                      |
| Airways wave 10      | 10–20 min                   | about 12 min                     |
| Airways boss (act 1) | 1.5–2.5 h of active play    | 1.8 h (1.5–2.1 h)                |
| Lungs boss           | 5–10 h of active play       | 5.0 h (2.6–6.2 h)                |
| Gut wave 20          | after the Lungs boss        | 6.1 h (3.9–7.9 h)                |
| Gut boss             | 10 h of active play or more | more than 12 h (fastest 9.3 h)   |

Measured with 8 seeds over 12 hours; in brackets the range without the
slowest and fastest seeds. The scripted player looks at the game every five
seconds and never pauses, so people will be slower.

## Rules the values must keep

- **Careful beats reckless.** A player who follows the bands of the Screening
  Station reaches the Lungs boss after about 5.0 h, a player who only breeds
  for strength after about 8.3 h, with about 40 collapses in 12 h instead
  of none.
- **Low tolerance can be repaired.** Once the station is built, a careful
  player leads a pair out of the low band in under an hour. In the
  simulation 5 of 32 games were low at that point and needed 2–45 minutes.
- **No collapse before the station.** Symptoms of low harmony start late in
  act 1 at the earliest.
- **Something to buy.** The stock of amino acids stays within a few upgrades'
  worth after the first hour.

`tests/unit/balance.test.ts` checks these rules with short simulated games.

## Main levers

| Lever                                  | File             | Effect                                      |
| -------------------------------------- | ---------------- | ------------------------------------------- |
| `TOL.mutation.shift`                   | `traits.json`    | how fast selection can restore tolerance    |
| `toleranceCost`                        | `breeding.json`  | what every other mutation costs             |
| `friendlyFire.divisor`                 | `battle.json`    | how much low tolerance hurts in battle      |
| `AFF` drift and leap                   | `traits.json`    | speed of growth, and with it all wave times |
| `scaling`, `enemy`, `guardian`, `boss` | `pathogens.json` | length of each region                       |

## Known limits

- The Gut is tuned roughly. Neutralization destroys normal enemies at once
  whatever their armour, so lucky squads pass its early waves faster than
  planned.
- The scripted players use neither the special isotypes nor auto-battle.
