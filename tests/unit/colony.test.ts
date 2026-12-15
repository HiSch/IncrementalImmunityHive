// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { breedingTicks, chamberCapacity } from '../../src/core/breeding';
import {
  colonyRates,
  freeSlots,
  lifespanTicks,
  producerRate,
  slotCount,
  supplierTicks,
  upgradeCost,
} from '../../src/core/colony';
import { applyCommand, type Command } from '../../src/core/commands';
import { createGame, type GameState } from '../../src/core/state';
import { advance } from '../../src/core/tick';
import { DATA, withProgress } from './helpers';

function run(state: GameState, command: Command): GameState {
  const result = applyCommand(state, command, DATA);
  if (!result.ok) throw new Error(`${command.type} failed: ${result.error}`);
  return result.state;
}

/** A game with `count` offspring waiting in the Selection Chamber. */
function withOffspring(count: number, seed = 5): GameState {
  const state = createGame(seed, DATA);
  return advance(state, breedingTicks(state, DATA) * count, DATA);
}

function rich(state: GameState): GameState {
  return withProgress({ ...state, resources: { aminoAcids: 1e6, cytokines: 1e6 } });
}

describe('slots and chambers', () => {
  it('starts with the slots from the game design document', () => {
    const state = createGame(1, DATA);
    expect(chamberCapacity(state, DATA)).toBe(4);
    expect(slotCount(state, DATA, 'producer')).toBe(2);
    expect(slotCount(state, DATA, 'supplier')).toBe(0);
    expect(slotCount(state, DATA, 'defender')).toBe(3);
  });

  it('charges base × factor^level, rounded up', () => {
    let state = rich(createGame(1, DATA));
    const ducts = DATA.colony.buildings.find((b) => b.id === 'nutrientDucts')!;
    expect(upgradeCost(state, ducts)).toEqual({ aminoAcids: 20 });
    state = run(state, { type: 'upgrade', buildingId: 'nutrientDucts' });
    expect(upgradeCost(state, ducts)).toEqual({ aminoAcids: 29 });
    state = run(state, { type: 'upgrade', buildingId: 'nutrientDucts' });
    expect(upgradeCost(state, ducts)).toEqual({ aminoAcids: Math.ceil(20 * 1.45 ** 2) });
    expect(slotCount(state, DATA, 'producer')).toBe(4);
    expect(state.resources.aminoAcids).toBe(1e6 - 20 - 29);
  });

  it('refuses upgrades the player cannot afford', () => {
    const state = withProgress(createGame(1, DATA));
    const result = applyCommand(state, { type: 'upgrade', buildingId: 'signalLab' }, DATA);
    expect(result).toMatchObject({ ok: false, error: 'cannotAfford' });
    expect(result.state).toBe(state);
  });

  it('needs cytokines for the Follicle Barracks and stops at 12 defender slots', () => {
    let state = withProgress({
      ...createGame(1, DATA),
      resources: { aminoAcids: 1e6, cytokines: 0 },
    });
    expect(
      applyCommand(state, { type: 'upgrade', buildingId: 'follicleBarracks' }, DATA),
    ).toMatchObject({ ok: false, error: 'cannotAfford' });
    state = rich(state);
    for (let i = 0; i < 9; i++)
      state = run(state, { type: 'upgrade', buildingId: 'follicleBarracks' });
    expect(slotCount(state, DATA, 'defender')).toBe(12);
    expect(
      applyCommand(state, { type: 'upgrade', buildingId: 'follicleBarracks' }, DATA),
    ).toMatchObject({ ok: false, error: 'maxLevel' });
  });

  it('opens a place in the Selection Chamber per level', () => {
    let state = rich(createGame(1, DATA));
    state = run(state, { type: 'upgrade', buildingId: 'selectionChamber' });
    expect(chamberCapacity(state, DATA)).toBe(5);
    state = advance(state, breedingTicks(state, DATA) * 10, DATA);
    expect(state.breeding.chamber).toHaveLength(5);
  });

  it('opens the Signal Lab and the Barracks only after the first battles', () => {
    const state = { ...createGame(1, DATA), resources: { aminoAcids: 1e6, cytokines: 1e6 } };
    for (const buildingId of ['signalLab', 'follicleBarracks']) {
      expect(applyCommand(state, { type: 'upgrade', buildingId }, DATA)).toMatchObject({
        ok: false,
        error: 'locked',
      });
    }
    expect(
      applyCommand(
        withProgress(state, 'airways', 1),
        { type: 'upgrade', buildingId: 'follicleBarracks' },
        DATA,
      ).ok,
    ).toBe(true);
    expect(
      applyCommand(
        withProgress(state, 'airways', 2),
        { type: 'upgrade', buildingId: 'signalLab' },
        DATA,
      ).ok,
    ).toBe(false);
  });
});

describe('roles', () => {
  it('assigns an offspring to a free slot and refuses a full role', () => {
    let state = withOffspring(3);
    const [a, b, c] = state.breeding.chamber;
    state = run(state, { type: 'assign', cellId: a!.id, role: 'producer' });
    state = run(state, { type: 'assign', cellId: b!.id, role: 'producer' });
    expect(freeSlots(state, DATA, 'producer')).toBe(0);
    expect(state.colony.members.map((m) => m.cell.id)).toEqual([a!.id, b!.id]);
    expect(state.breeding.chamber.map((x) => x.id)).toEqual([c!.id]);
    expect(state.stats.assigned).toBe(2);
    const full = applyCommand(state, { type: 'assign', cellId: c!.id, role: 'producer' }, DATA);
    expect(full).toMatchObject({ ok: false, error: 'noFreeSlot' });
    const noLab = applyCommand(state, { type: 'assign', cellId: c!.id, role: 'supplier' }, DATA);
    expect(noLab).toMatchObject({ ok: false, error: 'noFreeSlot' });
  });

  it('produces 0.2 × √(1 + PRO / 20) amino acids per second', () => {
    let state = withOffspring(1);
    const cell = state.breeding.chamber[0]!;
    state = run(state, { type: 'assign', cellId: cell.id, role: 'producer' });
    const rate = producerRate(cell, DATA);
    const pro =
      (cell.genome.PRO!.alleles[0] as number) / 2 + (cell.genome.PRO!.alleles[1] as number) / 2;
    expect(rate).toBeCloseTo(0.2 * Math.sqrt(1 + pro / 20), 10);
    const before = state.resources.aminoAcids;
    const after = advance(state, 100, DATA);
    expect(after.resources.aminoAcids - before).toBeCloseTo(rate * 10, 6);
    expect(colonyRates(state, DATA).aminoAcids).toBeCloseTo(rate, 10);
  });

  it('lets suppliers turn 5 AA into 1 CYT and wait when amino acids run out', () => {
    let state = rich(withOffspring(1));
    state = run(state, { type: 'upgrade', buildingId: 'signalLab' });
    const cell = state.breeding.chamber[0]!;
    state = run(state, { type: 'assign', cellId: cell.id, role: 'supplier' });
    const interval = supplierTicks(cell, DATA);
    state = { ...state, resources: { aminoAcids: 12, cytokines: 0 } };
    const once = advance(state, interval, DATA);
    expect(once.resources).toEqual({ aminoAcids: 7, cytokines: 1 });
    const starved = advance(once, interval * 5, DATA);
    expect(starved.resources).toEqual({ aminoAcids: 2, cytokines: 2 });
    // A waiting supplier converts as soon as input arrives.
    const fed = advance({ ...starved, resources: { aminoAcids: 5, cytokines: 2 } }, 1, DATA);
    expect(fed.resources).toEqual({ aminoAcids: 0, cytokines: 3 });
  });

  it('retires cells at the end of their lifespan, offline included', () => {
    let state = withOffspring(1);
    const cell = state.breeding.chamber[0]!;
    state = run(state, { type: 'assign', cellId: cell.id, role: 'defender' });
    const life = lifespanTicks(cell, DATA);
    expect(life).toBe(
      Math.round(
        (((cell.genome.LIF!.alleles[0] as number) + (cell.genome.LIF!.alleles[1] as number)) / 2) *
          60 *
          10,
      ),
    );
    expect(advance(state, life - 1, DATA).colony.members).toHaveLength(1);
    const done = advance(state, life, DATA);
    expect(done.colony.members).toHaveLength(0);
    expect(done.stats.retired).toBe(1);
  });

  it('releases a colony cell for amino acids', () => {
    let state = withOffspring(1);
    const cell = state.breeding.chamber[0]!;
    state = run(state, { type: 'assign', cellId: cell.id, role: 'producer' });
    const released = run(state, { type: 'release', cellId: cell.id });
    expect(released.colony.members).toHaveLength(0);
    expect(released.resources.aminoAcids).toBe(
      state.resources.aminoAcids + DATA.colony.releaseAminoAcids,
    );
    expect(applyCommand(released, { type: 'release', cellId: cell.id }, DATA)).toMatchObject({
      ok: false,
      error: 'unknownCell',
    });
  });
});

describe("Mnemos's Archive", () => {
  function promoteAll(state: GameState, rounds: number): GameState {
    let next = state;
    for (let i = 0; i < rounds; i++) {
      next = advance(next, breedingTicks(next, DATA), DATA);
      next = run(next, { type: 'promote', cellId: next.breeding.chamber[0]!.id });
    }
    return next;
  }

  it('keeps replaced parents as blueprints, newest first, in three slots', () => {
    const start = createGame(8, DATA);
    const state = promoteAll(start, 5);
    expect(state.archive.blueprints).toHaveLength(3);
    const first = promoteAll(start, 1);
    expect(['B-0001', 'T-0002']).toContain(first.archive.blueprints[0]!.cell.id);
    expect(state.archive.blueprints[0]!.archivedTick).toBeGreaterThan(
      state.archive.blueprints[2]!.archivedTick,
    );
  });

  it('never pushes out a kept blueprint', () => {
    let state = promoteAll(createGame(9, DATA), 1);
    const kept = state.archive.blueprints[0]!.cell.id;
    state = run(state, { type: 'pinBlueprint', cellId: kept, pinned: true });
    state = promoteAll(state, 6);
    expect(state.archive.blueprints.map((b) => b.cell.id)).toContain(kept);
    expect(state.archive.blueprints).toHaveLength(3);
  });

  it('drops the new blueprint when every slot is kept', () => {
    let state = promoteAll(createGame(10, DATA), 3);
    for (const b of state.archive.blueprints)
      state = run(state, { type: 'pinBlueprint', cellId: b.cell.id, pinned: true });
    const ids = state.archive.blueprints.map((b) => b.cell.id);
    state = promoteAll(state, 2);
    expect(state.archive.blueprints.map((b) => b.cell.id)).toEqual(ids);
  });
});
