// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import {
  friendlyFireChance,
  regionById,
  simulateBattle,
  specialChance,
  squadFor,
  waveEnemies,
  waveRewards,
  type BattleInput,
  type Fighter,
} from '../../src/core/battle';
import { breedingTicks } from '../../src/core/breeding';
import { applyCommand, type Command } from '../../src/core/commands';
import { createGame, type GameState } from '../../src/core/state';
import { advance } from '../../src/core/tick';
import { logAt, unitsAt } from '../../src/ui/battleLog';
import { DATA, withProgress } from './helpers';

function fighter(id: string, values: Partial<Fighter> = {}): Fighter {
  return {
    id,
    isotype: 'IgG',
    affinity: 8.5,
    stability: 8.5,
    profile: 'generalist',
    tolerance: 78,
    neutralization: 0,
    tagging: 0,
    complement: 0,
    oldStrain: false,
    memoryBonus: 0,
    ...values,
  };
}

function squad(count: number, values: Partial<Fighter> = {}): Fighter[] {
  return Array.from({ length: count }, (_, i) => fighter(`B-${1000 + i}`, values));
}

function input(region: string, wave: number, fighters: Fighter[], seed = 1): BattleInput {
  return { region, wave, seed, squad: fighters, resistance: {} };
}

/** Share of seeds 1..n that end in victory. */
function winRate(region: string, wave: number, fighters: Fighter[], seeds = 20): number {
  let wins = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    if (simulateBattle(input(region, wave, fighters, seed), DATA).outcome === 'victory') wins++;
  }
  return wins / seeds;
}

function run(state: GameState, command: Command): GameState {
  const result = applyCommand(state, command, DATA);
  if (!result.ok) throw new Error(`${command.type} failed: ${result.error}`);
  return result.state;
}

/** A game with `count` defenders from the first offspring. */
function withDefenders(count: number, seed = 3): GameState {
  let state = createGame(seed, DATA);
  state = advance(state, breedingTicks(state, DATA) * count, DATA);
  for (const cell of state.breeding.chamber.slice(0, count)) {
    state = run(state, { type: 'assign', cellId: cell.id, role: 'defender' });
  }
  return state;
}

describe('battle simulation', () => {
  it('ends the same way every time for the same input', () => {
    const i = input('airways', 9, squad(5, { affinity: 15, neutralization: 3, complement: 2 }), 42);
    const a = simulateBattle(i, DATA);
    const b = simulateBattle(structuredClone(i), DATA);
    expect(b).toEqual(a);
    expect(a.events.length).toBeGreaterThan(10);
    // Another seed plays out differently.
    expect(simulateBattle({ ...i, seed: 43 }, DATA).events).not.toEqual(a.events);
  });

  it('lets the founders win the first wave and lose the boss', () => {
    expect(winRate('airways', 1, squad(3))).toBe(1);
    expect(winRate('airways', 15, squad(3))).toBe(0);
  });

  it('needs bred affinity and the viral profile against the Sniffle Strain', () => {
    // Exit criterion of M4: at least one pathogen requires a deliberately bred trait.
    expect(winRate('airways', 15, squad(12, { affinity: 30 }))).toBeLessThan(0.5);
    expect(winRate('airways', 15, squad(12, { affinity: 30, profile: 'viral' }))).toBe(1);
  });

  it('lets parasite armour stop weak hits', () => {
    const weak = simulateBattle(input('gut', 1, squad(12, { affinity: 20 })), DATA);
    const strong = simulateBattle(
      input('gut', 1, squad(12, { affinity: 200, stability: 60 })),
      DATA,
    );
    expect(weak.outcome).not.toBe('victory');
    expect(strong.outcome).toBe('victory');
    const hits = weak.events.filter((e) => e.kind === 'hit');
    // max(1, AFF − armour): every hit of AFF 20 against armour 40 does 1 damage.
    expect(hits.every((e) => e.amount === 1)).toBe(true);
  });

  it('applies the target profile: ×1.5 matching, ×1 generalist, ×0.8 other', () => {
    const firstHit = (profile: string) =>
      simulateBattle(
        input('airways', 1, [fighter('B-1', { affinity: 10, profile })]),
        DATA,
      ).events.find((e) => e.kind === 'hit')!.amount;
    expect(firstHit('viral')).toBeCloseTo(15);
    expect(firstHit('generalist')).toBeCloseTo(10);
    expect(firstHit('bacterial')).toBeCloseTo(8);
  });

  it('gives IgM three targets at once and more hit points', () => {
    const r = simulateBattle(input('lungs', 1, [fighter('B-1', { isotype: 'IgM' })]), DATA);
    const firstTick = r.events.find((e) => e.kind === 'hit')!.t;
    const hits = r.events.filter((e) => e.kind === 'hit' && e.t === firstTick);
    expect(hits.length).toBeGreaterThan(1);
    expect(hits.length).toBeLessThanOrEqual(3);
    expect(r.units[0]!.maxHp).toBeCloseTo(8.5 * 10 * 1.8);
  });

  it('weakens defenders born before an antigenic drift', () => {
    const firstHit = (oldStrain: boolean) =>
      simulateBattle(
        input('airways', 1, [fighter('B-1', { affinity: 10, oldStrain })]),
        DATA,
      ).events.find((e) => e.kind === 'hit')!.amount;
    expect(firstHit(true)).toBeCloseTo(firstHit(false)! * 0.8);
  });

  it('uses diminishing returns for the specials', () => {
    expect(specialChance(0, 100)).toBe(0);
    expect(specialChance(100, 100)).toBe(0.5);
    expect(specialChance(1e9, 150)).toBeLessThan(1);
    const r = simulateBattle(
      input('airways', 9, squad(6, { affinity: 20, neutralization: 1e6, tagging: 1e6 })),
      DATA,
    );
    expect(r.events.some((e) => e.kind === 'neutralize')).toBe(true);
  });

  it('only fires on the body below tolerance 40: (40 − TOL) / 100', () => {
    expect(friendlyFireChance(78, DATA)).toBe(0);
    expect(friendlyFireChance(40, DATA)).toBe(0);
    expect(friendlyFireChance(20, DATA)).toBeCloseTo(0.2);
    const calm = simulateBattle(input('airways', 5, squad(4)), DATA);
    const reckless = simulateBattle(input('airways', 5, squad(4, { tolerance: 0 }), 7), DATA);
    expect(calm.friendlyHits).toBe(0);
    expect(reckless.friendlyHits).toBeGreaterThan(0);
    expect(reckless.events.filter((e) => e.kind === 'self')).toHaveLength(reckless.friendlyHits);
  });

  it('lets bacteria split and builds waves from the data', () => {
    const lungs = regionById(DATA, 'lungs')!;
    const r = simulateBattle(input('lungs', 1, squad(1, { affinity: 1, stability: 1000 })), DATA);
    expect(r.events.some((e) => e.kind === 'spawn')).toBe(true);
    expect(waveEnemies(lungs, 10)[0]!.role).toBe('guardian');
    expect(waveEnemies(lungs, lungs.waves)).toEqual([{ ...lungs.boss, role: 'boss' }]);
    const airways = regionById(DATA, 'airways')!;
    const wave4 = waveEnemies(airways, 4);
    expect(wave4).toHaveLength(airways.count.base + 1);
    expect(wave4[0]!.hp).toBeCloseTo(airways.enemy.hp * airways.scaling.hp ** 3);
  });

  it('pays more for later waves and counts waves over all regions', () => {
    const airways = regionById(DATA, 'airways')!;
    const lungs = regionById(DATA, 'lungs')!;
    expect(waveRewards(DATA, airways, 1)).toEqual({ aminoAcids: 10, antigens: 1 });
    expect(waveRewards(DATA, airways, 10).antigens).toBe(DATA.battle.rewards.guardianAntigens);
    expect(waveRewards(DATA, lungs, 1).aminoAcids).toBeGreaterThan(
      waveRewards(DATA, airways, 15).aminoAcids,
    );
  });

  it('replays to hit points and log lines for the text log', () => {
    const r = simulateBattle(input('airways', 2, squad(3)), DATA);
    const start = unitsAt(r, 0);
    expect(start.every((u) => u.hp === u.info.maxHp)).toBe(true);
    const end = unitsAt(r, r.ticks);
    expect(end.filter((u) => u.info.side === 'enemy').every((u) => u.hp <= 0)).toBe(true);
    const lines = logAt(r, r.ticks, 5, 'airway tissue');
    expect(lines).toHaveLength(5);
    expect(lines.at(-1)!.text).toMatch(/destroyed/);
  });
});

describe('battle command', () => {
  it('needs a squad and an open wave', () => {
    const state = createGame(1, DATA);
    expect(applyCommand(state, { type: 'battle', region: 'airways', wave: 1 }, DATA)).toMatchObject(
      {
        ok: false,
        error: 'noSquad',
      },
    );
    const armed = withDefenders(1);
    for (const [command, error] of [
      [{ type: 'battle', region: 'airways', wave: 2 }, 'unknownWave'],
      [{ type: 'battle', region: 'lungs', wave: 1 }, 'locked'],
      [{ type: 'battle', region: 'nose', wave: 1 }, 'unknownRegion'],
    ] as const) {
      expect(applyCommand(armed, command, DATA)).toMatchObject({ ok: false, error });
    }
  });

  it('pays rewards, unlocks the next wave and makes the squad rest', () => {
    let state = withDefenders(3);
    state = run(state, { type: 'battle', region: 'airways', wave: 1 });
    expect(state.battle.last?.outcome).toBe('victory');
    expect(state.battle.last?.firstClear).toBe(true);
    expect(state.battle.regions.airways?.cleared).toBe(1);
    expect(state.resources.aminoAcids).toBe(10);
    expect(state.antigens.viral).toBe(1);
    expect(state.stats).toMatchObject({ battles: 1, victories: 1 });
    expect(state.colony.members.every((m) => m.wins === 1 && m.fought[0] === 'viral')).toBe(true);
    expect(applyCommand(state, { type: 'battle', region: 'airways', wave: 2 }, DATA)).toMatchObject(
      {
        ok: false,
        error: 'recovering',
      },
    );
    state = advance(state, DATA.battle.recoverySeconds * DATA.breeding.tickRate, DATA);
    expect(applyCommand(state, { type: 'battle', region: 'airways', wave: 2 }, DATA).ok).toBe(true);
  });

  it('replays the stored battle exactly', () => {
    const state = run(withDefenders(3), { type: 'battle', region: 'airways', wave: 1 });
    const last = state.battle.last!;
    expect(simulateBattle(last.input, DATA).outcome).toBe(last.outcome);
  });

  it('costs Soma Integrity and lifespan when the squad loses', () => {
    let state = withProgress(withDefenders(1), 'airways', 14);
    const before = state.colony.members[0]!;
    state = run(state, { type: 'battle', region: 'airways', wave: 15 });
    expect(state.battle.last?.outcome).not.toBe('victory');
    expect(state.soma).toBeLessThanOrEqual(DATA.battle.soma.start - DATA.battle.soma.lossPerDefeat);
    expect(state.battle.regions.airways?.cleared).toBe(14);
    const after = state.colony.members[0]!;
    if (state.battle.last?.exhausted) expect(after.retiresTick).toBeLessThan(before.retiresTick);
    // Soma regenerates slowly.
    const later = advance(state, 60 * DATA.breeding.tickRate, DATA);
    expect(later.soma).toBeCloseTo(state.soma + DATA.battle.soma.regenPerMinute, 5);
  });

  it('marks an antigenic drift on every third first clear of a virus wave', () => {
    let state = withProgress(withDefenders(3), 'airways', 2);
    state = advance(state, 100, DATA);
    state = run(state, { type: 'battle', region: 'airways', wave: 3 });
    expect(state.battle.last?.outcome).toBe('victory');
    expect(state.battle.regions.airways?.driftTick).toBe(state.battle.last!.tick);
    const region = regionById(DATA, 'airways')!;
    expect(squadFor(state, DATA, region).every((f) => f.oldStrain)).toBe(true);
  });

  it('lets bacteria adapt to the profile that hurt them most', () => {
    let state = withProgress(withDefenders(3), 'airways', 15);
    // Strong defenders, so the first lung wave is won.
    state = {
      ...state,
      colony: {
        ...state.colony,
        members: state.colony.members.map((m) => ({
          ...m,
          cell: {
            ...m.cell,
            genome: { ...m.cell.genome, AFF: { alleles: [300, 300], mutations: [] } },
          },
        })),
      },
    };
    state = run(state, { type: 'battle', region: 'lungs', wave: 1 });
    expect(state.battle.last?.outcome).toBe('victory');
    const resistance = state.battle.regions.lungs!.resistance;
    expect(Object.values(resistance)).toEqual([0.03]);
  });

  it('switches isotypes for cytokines once unlocked', () => {
    let state = withDefenders(1);
    const id = state.colony.members[0]!.cell.id;
    expect(state.colony.members[0]!.isotype).toBe('IgG');
    const locked = applyCommand(state, { type: 'setIsotype', cellId: id, isotype: 'IgM' }, DATA);
    expect(locked).toMatchObject({ ok: false, error: 'locked' });
    state = withProgress(state, 'airways', 5);
    const poor = applyCommand(state, { type: 'setIsotype', cellId: id, isotype: 'IgM' }, DATA);
    expect(poor).toMatchObject({ ok: false, error: 'cannotAfford' });
    state = { ...state, resources: { aminoAcids: 0, cytokines: 10 } };
    state = run(state, { type: 'setIsotype', cellId: id, isotype: 'IgM' });
    expect(state.colony.members[0]!.isotype).toBe('IgM');
    expect(state.resources.cytokines).toBe(7);
  });

  it('turns veteran defenders into memory cells when they retire', () => {
    let state = withDefenders(1);
    state = {
      ...state,
      colony: {
        ...state.colony,
        members: state.colony.members.map((m) => ({ ...m, wins: 5, fought: ['viral'] })),
      },
    };
    const retires = state.colony.members[0]!.retiresTick;
    state = advance(state, retires - state.tick, DATA);
    expect(state.colony.memory).toHaveLength(1);
    expect(state.colony.memory[0]!.families).toEqual(['viral']);
    const region = regionById(DATA, 'airways')!;
    state = withDefenders(1);
    state = {
      ...state,
      colony: { ...state.colony, memory: [{ id: 'B-9', families: ['viral'], retiredTick: 0 }] },
    };
    expect(squadFor(state, DATA, region)[0]!.memoryBonus).toBeCloseTo(0.01);
  });
});

describe('priming', () => {
  it('spends antigen samples to steer Thal towards a family', () => {
    let state = createGame(5, DATA);
    expect(applyCommand(state, { type: 'prime', family: 'viral' }, DATA)).toMatchObject({
      ok: false,
      error: 'locked',
    });
    state = withProgress(state, 'airways', 10);
    expect(applyCommand(state, { type: 'prime', family: 'viral' }, DATA)).toMatchObject({
      ok: false,
      error: 'cannotAfford',
    });
    state = { ...state, antigens: { ...state.antigens, viral: 12 } };
    state = run(state, { type: 'prime', family: 'viral' });
    expect(state.antigens.viral).toBe(2);
    expect(state.breeding.priming).toEqual({ family: 'viral', left: 10 });
    state = advance(state, breedingTicks(state, DATA) * 4, DATA);
    expect(state.breeding.priming?.left).toBe(6);
    // Primed flips land on the family only.
    const flipped = state.breeding.chamber
      .map((c) => c.genome.TGT!)
      .filter((g) => g.mutations.includes('flip'));
    for (const g of flipped) expect(g.alleles[1]).toBe('viral');
  });

  it('ends after the primed offspring', () => {
    let state = withProgress(createGame(6, DATA), 'airways', 10);
    state = { ...state, antigens: { ...state.antigens, viral: 10 } };
    state = run(state, { type: 'prime', family: 'viral' });
    state = {
      ...state,
      colony: { ...state.colony, buildings: { ...state.colony.buildings, selectionChamber: 20 } },
    };
    state = advance(state, breedingTicks(state, DATA) * 10, DATA);
    expect(state.breeding.chamber).toHaveLength(10);
    expect(state.breeding.priming).toBeNull();
  });
});
