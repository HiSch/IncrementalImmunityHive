// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Balancing simulation: `npm run sim`. Plays several seeds with each scripted
 * strategy in fast-forward and prints when the pacing marks are reached.
 * SIM_HOURS and SIM_SEEDS change the length and the number of seeds.
 */

import { test } from 'vitest';
import { GAME_DATA } from '../src/app/gameData';
import { createGame } from '../src/core/state';
import { play, snapshot, type Snapshot, type StrategyId } from './player';

const HOURS = Number(process.env.SIM_HOURS ?? 4);
const SEEDS = Number(process.env.SIM_SEEDS ?? 5);
const CHECKPOINTS_MIN = [5, 15, 30, 60, 90, 120, 180, 240, 360, 480].filter((m) => m <= HOURS * 60);
const AFF_MARKS = [15, 20, 30, 50, 100];
/** Waves cleared over all regions; the bosses are 15 (Airways), 40 (Lungs) and 70 (Gut). */
const WAVE_MARKS = [1, 5, 10, 15, 20, 30, 40, 55, 70];

function minutes(seconds: number | undefined): string {
  return seconds === undefined ? '–' : `${Math.round(seconds / 60)}`;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

for (const strategy of ['affinity', 'balanced', 'proliferation', 'careful'] as StrategyId[]) {
  test(`balance: ${strategy}`, () => {
    const rows: Snapshot[][] = [];
    const marks: (number | undefined)[][] = [];
    const waveMarks: (number | undefined)[][] = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const seen: Snapshot[] = [];
      const reached: (number | undefined)[] = AFF_MARKS.map(() => undefined);
      const waves: (number | undefined)[] = WAVE_MARKS.map(() => undefined);
      let next = 0;
      play(createGame(seed, GAME_DATA), GAME_DATA, {
        seconds: HOURS * 3600,
        strategy,
        observe: (state) => {
          const s = snapshot(state, GAME_DATA);
          AFF_MARKS.forEach((m, i) => {
            if (reached[i] === undefined && s.pairAFF >= m) reached[i] = s.seconds;
          });
          WAVE_MARKS.forEach((m, i) => {
            if (waves[i] === undefined && s.cleared >= m) waves[i] = s.seconds;
          });
          if (next < CHECKPOINTS_MIN.length && s.seconds >= CHECKPOINTS_MIN[next]! * 60) {
            seen.push(s);
            next += 1;
          }
        },
      });
      rows.push(seen);
      marks.push(reached);
      waveMarks.push(waves);
    }
    const lines = [`\nStrategy "${strategy}", ${SEEDS} seeds, median values`];
    lines.push(
      'min   AFF    PRO   TOL     AA  AA/next   CYT  cells  born  breed  wave  soma  harm  coll  left  ANT    FF  won/fought  buildings',
    );
    CHECKPOINTS_MIN.forEach((m, i) => {
      const at = rows.map((r) => r[i]!).filter(Boolean);
      const med = (f: (s: Snapshot) => number) => median(at.map(f));
      const levels = Object.entries(at[0]!.buildings)
        .map(([k, v]) => `${k.slice(0, 6)}:${v}`)
        .join(' ');
      lines.push(
        [
          String(m).padStart(3),
          med((s) => s.pairAFF)
            .toFixed(1)
            .padStart(6),
          med((s) => s.pairPRO)
            .toFixed(1)
            .padStart(6),
          med((s) => s.pairTOL)
            .toFixed(0)
            .padStart(5),
          med((s) => s.aminoAcids)
            .toFixed(0)
            .padStart(6),
          med((s) => s.aaPerUpgrade)
            .toFixed(1)
            .padStart(9),
          med((s) => s.cytokines)
            .toFixed(0)
            .padStart(7),
          med((s) => s.members)
            .toFixed(0)
            .padStart(6),
          med((s) => s.born)
            .toFixed(0)
            .padStart(5),
          `${med((s) => s.breedSeconds).toFixed(1)}s`.padStart(7),
          med((s) => s.cleared)
            .toFixed(0)
            .padStart(6),
          med((s) => s.soma)
            .toFixed(0)
            .padStart(6),
          med((s) => s.harmony)
            .toFixed(0)
            .padStart(6),
          med((s) => s.collapses)
            .toFixed(0)
            .padStart(6),
          med((s) => s.defected)
            .toFixed(0)
            .padStart(6),
          med((s) => s.antigens)
            .toFixed(0)
            .padStart(5),
          med((s) => s.friendlyFire)
            .toFixed(0)
            .padStart(6),
          `${med((s) => s.victories)}/${med((s) => s.battles)}`.padStart(12),
          ` ${levels}`,
        ].join(''),
      );
    });
    lines.push('Minutes until the pair reaches AFF (per seed):');
    AFF_MARKS.forEach((m, i) => {
      lines.push(`  AFF ${String(m).padStart(3)}: ${marks.map((r) => minutes(r[i])).join(', ')}`);
    });
    lines.push('Minutes until waves are cleared (per seed):');
    WAVE_MARKS.forEach((m, i) => {
      lines.push(
        `  wave ${String(m).padStart(2)}: ${waveMarks.map((r) => minutes(r[i])).join(', ')}`,
      );
    });
    console.log(lines.join('\n'));
  });
}
