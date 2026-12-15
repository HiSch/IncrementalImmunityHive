// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { breedingTicks } from '../../src/core/breeding';
import { applyCommand, type Command } from '../../src/core/commands';
import { settleAway } from '../../src/core/offline';
import { createGame, type GameState } from '../../src/core/state';
import { advance, project } from '../../src/core/tick';
import { DATA, withProgress } from './helpers';

const HOUR = 3600 * DATA.breeding.tickRate;

function run(state: GameState, command: Command): GameState {
  const result = applyCommand(state, command, DATA);
  if (!result.ok) throw new Error(`${command.type} failed: ${result.error}`);
  return result.state;
}

/** A small working colony: two producers, one supplier, a bigger chamber. */
function colony(): GameState {
  let state = createGame(31, DATA);
  state = withProgress({ ...state, resources: { aminoAcids: 500, cytokines: 0 } });
  state = run(state, { type: 'upgrade', buildingId: 'signalLab' });
  state = run(state, { type: 'upgrade', buildingId: 'selectionChamber' });
  state = advance(state, breedingTicks(state, DATA) * 3, DATA);
  const [a, b, c] = state.breeding.chamber;
  state = run(state, { type: 'assign', cellId: a!.id, role: 'producer' });
  state = run(state, { type: 'assign', cellId: b!.id, role: 'producer' });
  state = run(state, { type: 'assign', cellId: c!.id, role: 'supplier' });
  return state;
}

describe('offline progress', () => {
  it('simulates short absences tick by tick', () => {
    const state = colony();
    const { state: after, report } = settleAway(state, 5 * 60 * 10, DATA);
    expect(after).toEqual(advance(state, 3000, DATA));
    expect(report.projected).toBe(false);
    expect(report.seconds).toBe(300);
  });

  it('projects long absences close to the exact result', () => {
    const state = colony();
    const exact = advance(state, HOUR, DATA);
    const projected = project(state, HOUR, DATA);
    expect(projected.tick).toBe(exact.tick);
    expect(projected.colony.members.length).toBe(exact.colony.members.length);
    expect(projected.stats.born).toBe(exact.stats.born);
    // Suppliers turn 5 AA into 1 CYT, so compare the total in amino acids.
    const worth = (s: GameState) => s.resources.aminoAcids + 5 * s.resources.cytokines;
    expect(Math.abs(worth(projected) - worth(exact)) / worth(exact)).toBeLessThan(0.02);
    expect(Math.abs(projected.resources.cytokines - exact.resources.cytokines)).toBeLessThan(10);
  });

  it('reports births, retirements and resources after 8 hours away', () => {
    const state = colony();
    const { state: after, report } = settleAway(state, 8 * HOUR, DATA);
    expect(after.tick).toBe(state.tick + 8 * HOUR);
    expect(report.projected).toBe(true);
    expect(report.seconds).toBe(8 * 3600);
    expect(report.cappedSeconds).toBe(0);
    // The chamber filled up, then breeding waited; every worker's lifespan ran out.
    expect(report.chamberFull).toBe(true);
    expect(report.born).toBe(after.breeding.chamber.length - state.breeding.chamber.length);
    expect(report.retired).toBe(3);
    expect(after.colony.members).toHaveLength(0);
    expect(report.resources.aminoAcids).toBeCloseTo(
      after.resources.aminoAcids - state.resources.aminoAcids,
      6,
    );
    expect(report.resources.cytokines).toBeGreaterThan(0);
  });

  it('counts at most 24 hours', () => {
    const state = colony();
    const { report } = settleAway(state, 30 * HOUR, DATA);
    expect(report.seconds).toBe(24 * 3600);
    expect(report.cappedSeconds).toBe(6 * 3600);
  });

  it('settles 24 hours fast enough for a phone', () => {
    const state = colony();
    const start = performance.now();
    settleAway(state, 24 * HOUR, DATA);
    // The exit criterion is under one second on a mid-range phone; a desktop CI run must be far below.
    expect(performance.now() - start).toBeLessThan(300);
  });

  it('is deterministic', () => {
    const state = colony();
    expect(settleAway(state, 8 * HOUR, DATA)).toEqual(settleAway(state, 8 * HOUR, DATA));
  });
});
