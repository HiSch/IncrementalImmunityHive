// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { breedingSeconds, breedingTicks } from '../../src/core/breeding';
import { colonyRates, producerRate } from '../../src/core/colony';
import { applyCommand } from '../../src/core/commands';
import { settleAway } from '../../src/core/offline';
import { createGame, type Antibody, type GameState, type Role } from '../../src/core/state';
import { advance, project } from '../../src/core/tick';
import {
  collapse,
  harmonyState,
  isScreened,
  meanTolerance,
  toleranceBand,
  toleranceTrend,
} from '../../src/core/tolerance';
import { DATA, withProgress } from './helpers';

const MINUTE = 60 * DATA.breeding.tickRate;

function withTolerance(cell: Antibody, value: number): Antibody {
  return {
    ...cell,
    genome: { ...cell.genome, TOL: { alleles: [value, value], mutations: [] } },
  };
}

function withHarmony(state: GameState, harmony: number): GameState {
  return { ...state, story: { ...state.story, harmony } };
}

/** A colony whose pair and `count` workers all have the self-tolerance `tol`. */
function colony(tol: number, count: number, role: Role, change: Record<string, number> = {}) {
  let state = createGame(3, DATA);
  state = advance(state, breedingTicks(state, DATA) * count, DATA);
  for (const cell of state.breeding.chamber)
    state = applyCommand(state, { type: 'assign', cellId: cell.id, role }, DATA).state;
  const adapt = (cell: Antibody): Antibody => {
    const next = withTolerance(cell, tol);
    const genes = Object.entries(change).map(([id, v]) => [id, { alleles: [v, v], mutations: [] }]);
    return { ...next, genome: { ...next.genome, ...Object.fromEntries(genes) } };
  };
  const { pair } = state.breeding;
  return {
    ...state,
    breeding: {
      ...state.breeding,
      pair: { B: withTolerance(pair.B, tol), T: withTolerance(pair.T, tol) },
    },
    colony: {
      ...state.colony,
      members: state.colony.members.map((m) => ({ ...m, cell: adapt(m.cell) })),
    },
  } as GameState;
}

describe('harmony', () => {
  it('moves 2 % of the way to the mean tolerance every minute', () => {
    const state = colony(20, 2, 'producer');
    expect(meanTolerance(state, DATA)).toBeCloseTo(20);
    const later = advance(state, MINUTE, DATA);
    expect(later.story.harmony).toBeCloseTo(80 - 0.02 * 60, 6);
  });

  it('weights Vela and Thal three times', () => {
    const state = colony(80, 2, 'producer');
    const members = state.colony.members.map((m) => ({ ...m, cell: withTolerance(m.cell, 0) }));
    const mixed = { ...state, colony: { ...state.colony, members } };
    expect(meanTolerance(mixed, DATA)).toBeCloseTo((6 * 80) / 8);
  });

  it('gives the same harmony in the offline projection', () => {
    const state = colony(30, 0, 'producer');
    expect(project(state, 60 * MINUTE, DATA).story.harmony).toBeCloseTo(
      advance(state, 60 * MINUTE, DATA).story.harmony,
      6,
    );
  });

  it('causes symptoms by state', () => {
    const state = createGame(1, DATA);
    const id = (h: number) => harmonyState(withHarmony(state, h), DATA).id;
    expect([100, 60, 59.9, 40, 39, 20, 19, 0].map(id)).toEqual([
      'balanced',
      'balanced',
      'inflamed',
      'inflamed',
      'flare',
      'flare',
      'crisis',
      'crisis',
    ]);
    expect(breedingSeconds(withHarmony(state, 10), DATA)).toBeCloseTo(
      2 * breedingSeconds(state, DATA),
    );
  });

  it('slows producers while inflamed', () => {
    const state = colony(50, 1, 'producer');
    const rate = producerRate(state.colony.members[0]!.cell, DATA);
    expect(colonyRates(state, DATA).aminoAcids).toBeCloseTo(rate);
    const inflamed = withHarmony(state, 50);
    expect(colonyRates(inflamed, DATA).aminoAcids).toBeCloseTo(rate * 0.9);
    const made = advance(inflamed, 10, DATA).resources.aminoAcids - inflamed.resources.aminoAcids;
    expect(made).toBeCloseTo(rate * 0.9);
  });

  it('halves the recovery of Soma Integrity, then drains it down to a floor', () => {
    const base = { ...createGame(1, DATA), soma: 50 };
    const after = (h: number, soma = 50) =>
      advance({ ...withHarmony(base, h), soma }, MINUTE - 1, DATA).soma;
    expect(after(80)).toBeCloseTo(51, 1);
    expect(after(50)).toBeCloseTo(50.5, 1);
    expect(after(30)).toBeCloseTo(49.5, 1);
    expect(after(10)).toBeCloseTo(49, 1);
    expect(after(10, 10.2)).toBe(10);
    // The drain never lifts a value that is already below the floor.
    expect(after(10, 4)).toBe(4);
  });

  it('lets the least tolerant cell leave every 5 minutes in a flare', () => {
    const state = withHarmony(colony(30, 2, 'producer'), 30);
    const [a, b] = state.colony.members;
    const members = [a!, { ...b!, cell: withTolerance(b!.cell, 10) }];
    const flare = { ...state, colony: { ...state.colony, members } };
    const later = advance(flare, 5 * MINUTE, DATA);
    expect(later.stats.defected).toBe(1);
    expect(later.colony.members.map((m) => m.cell.id)).toEqual([a!.cell.id]);
    const tolerant = withHarmony(colony(45, 2, 'producer'), 30);
    expect(advance(tolerant, 5 * MINUTE, DATA).stats.defected).toBe(0);
  });
});

describe('Screening Station', () => {
  it('opens after act 1 and shows bands', () => {
    const rich = { ...createGame(1, DATA), resources: { aminoAcids: 1000, cytokines: 100 } };
    const build = { type: 'upgrade', buildingId: 'screeningStation' } as const;
    expect(applyCommand(rich, build, DATA)).toMatchObject({ ok: false, error: 'locked' });
    const built = applyCommand(withProgress(rich), build, DATA).state;
    expect(isScreened(rich, DATA)).toBe(false);
    expect(isScreened(built, DATA)).toBe(true);
    expect(applyCommand(built, build, DATA)).toMatchObject({ ok: false, error: 'maxLevel' });
    const cell = rich.breeding.pair.B;
    const band = (v: number) => toleranceBand(withTolerance(cell, v), DATA);
    expect([39.9, 40, 69.9, 70].map(band)).toEqual(['low', 'medium', 'medium', 'high']);
  });

  it('shows an arrow only for a clear difference to the parent', () => {
    const cell = createGame(1, DATA).breeding.pair.B;
    const trend = (v: number) =>
      toleranceTrend(withTolerance(cell, v), withTolerance(cell, 30), DATA);
    expect([25, 29.8, 30.4, 31].map(trend)).toEqual([-1, 0, 0, 1]);
  });
});

describe('collapse at Soma Integrity 0', () => {
  it('follows a lost battle and costs time and resources, not progress', () => {
    let state = withProgress(colony(80, 1, 'defender'), 'airways', 14);
    state = { ...state, soma: 1, resources: { aminoAcids: 100, cytokines: 9 } };
    const after = applyCommand(state, { type: 'battle', region: 'airways', wave: 15 }, DATA).state;
    expect(after.stats).toMatchObject({ collapses: 1, defeats: 1 });
    expect(after.soma).toBe(DATA.tolerance.collapse.somaAfter);
    expect(after.resources).toEqual({ aminoAcids: 50, cytokines: 4 });
    expect(after.battle.regions).toEqual(state.battle.regions);
    expect(after.colony.members).toHaveLength(1);
    const again = applyCommand(after, { type: 'battle', region: 'airways', wave: 1 }, DATA);
    expect(again).toMatchObject({ ok: false, error: 'recovering' });
    expect(after.battle.readyTick).toBe(
      state.tick + DATA.tolerance.collapse.restSeconds * DATA.breeding.tickRate,
    );
  });

  it('brings harmony part of the way back, but never lowers it', () => {
    const state = createGame(1, DATA);
    expect(collapse(withHarmony(state, 20), DATA).story.harmony).toBeCloseTo(35);
    expect(collapse(withHarmony(state, 90), DATA).story.harmony).toBe(90);
  });
});

describe('auto-battle', () => {
  const strong = () => withProgress(colony(80, 3, 'defender', { AFF: 40, STB: 40, LIF: 5000 }));
  const start = (state: GameState, wave = 3) =>
    applyCommand(state, { type: 'autoBattle', target: { region: 'airways', wave } }, DATA);

  it('opens after the boss and only repeats cleared waves', () => {
    const early = withProgress(createGame(1, DATA), 'airways', 14);
    expect(start(early)).toMatchObject({ ok: false, error: 'locked' });
    expect(start(withProgress(early), 16)).toMatchObject({ ok: false, error: 'unknownWave' });
  });

  it('fights whenever the squad is ready', () => {
    const state = start(strong()).state;
    const later = advance(state, 95 * DATA.breeding.tickRate, DATA);
    expect(later.stats.victories).toBe(4);
    expect(later.battle.auto).toEqual({ region: 'airways', wave: 3 });
    expect(later.resources.aminoAcids).toBeGreaterThan(0);
  });

  it('stops after a lost battle and waits for a weak Mara', () => {
    const weak = withProgress(colony(80, 1, 'defender'));
    const lost = advance(start(weak, 15).state, 10, DATA);
    expect(lost.battle).toMatchObject({ auto: null, autoStopped: true });
    expect(lost.stats.defeats).toBe(1);
    expect(start(lost).state.battle.autoStopped).toBe(false);
    const tired = advance({ ...start(strong()).state, soma: 20 }, 10, DATA);
    expect(tired.stats.battles).toBe(0);
    expect(tired.battle.auto).not.toBeNull();
  });

  it('earns about the same in the offline projection', () => {
    const state = start(strong()).state;
    const exact = advance(state, 120 * MINUTE, DATA);
    const projected = project(state, 120 * MINUTE, DATA);
    const ratio = projected.stats.victories / exact.stats.victories;
    expect(ratio).toBeGreaterThan(0.95);
    expect(ratio).toBeLessThan(1.05);
    expect(projected.battle.readyTick - projected.tick).toBeLessThan(MINUTE);
  });

  it('never makes Mara collapse while the player is away, and settles a day quickly', () => {
    const state = start(
      withProgress(colony(5, 3, 'defender', { AFF: 60, STB: 60, LIF: 5000 })),
      10,
    ).state;
    const before = performance.now();
    const { state: after, report } = settleAway(state, 24 * 60 * MINUTE, DATA);
    expect(performance.now() - before).toBeLessThan(1500);
    expect(after.stats.friendlyFire).toBeGreaterThan(0);
    expect(after.stats.collapses).toBe(0);
    expect(report.victories).toBeGreaterThan(0);
    expect(report.defected).toBeGreaterThan(0);
  });
});
