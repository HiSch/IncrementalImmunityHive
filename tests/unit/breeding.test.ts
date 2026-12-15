// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { breedingSeconds, breedingTicks, chamberCapacity, traitsOf } from '../../src/core/breeding';
import { applyCommand } from '../../src/core/commands';
import { createGame } from '../../src/core/state';
import { advance } from '../../src/core/tick';
import { DATA } from './helpers';

describe('breeding', () => {
  it('starts with Vela (B) and Thal (T) and an empty chamber', () => {
    const state = createGame(1, DATA);
    expect(state.breeding.pair.B.id).toBe('B-0001');
    expect(state.breeding.pair.T.id).toBe('T-0002');
    expect(state.breeding.chamber).toEqual([]);
  });

  it('breeds the first offspring after about 21 seconds with the founders', () => {
    const state = createGame(1, DATA);
    // 25 s × √(20 / 28)
    expect(breedingSeconds(state, DATA)).toBeCloseTo(21.13, 2);
    const ticks = breedingTicks(state, DATA);
    expect(advance(state, ticks - 1, DATA).breeding.chamber).toHaveLength(0);
    const after = advance(state, ticks, DATA);
    expect(after.breeding.chamber).toHaveLength(1);
    const child = after.breeding.chamber[0]!;
    expect(child.generation).toBe(1);
    expect(child.parents).toEqual(['B-0001', 'T-0002']);
    expect(child.id).toMatch(/^[BT]-0003$/);
  });

  it('pauses when the Selection Chamber is full and resumes when a place frees up', () => {
    let state = createGame(2, DATA);
    const ticks = breedingTicks(state, DATA);
    state = advance(state, ticks * 10, DATA);
    expect(state.breeding.chamber).toHaveLength(chamberCapacity(state, DATA));
    expect(state.stats.born).toBe(chamberCapacity(state, DATA));
    const result = applyCommand(
      state,
      { type: 'recycle', cellId: state.breeding.chamber[0]!.id },
      DATA,
    );
    expect(result.ok).toBe(true);
    state = advance(result.state, 1, DATA);
    expect(state.breeding.chamber).toHaveLength(chamberCapacity(state, DATA));
    expect(state.stats.born).toBe(chamberCapacity(state, DATA) + 1);
  });

  it('promotes an offspring into the parent place of its lineage', () => {
    let state = createGame(3, DATA);
    state = advance(state, breedingTicks(state, DATA), DATA);
    const child = state.breeding.chamber[0]!;
    const result = applyCommand(state, { type: 'promote', cellId: child.id }, DATA);
    expect(result.ok).toBe(true);
    expect(result.state.breeding.pair[child.lineage].id).toBe(child.id);
    expect(result.state.breeding.chamber).toHaveLength(0);
    expect(result.state.stats.promoted).toBe(1);
  });

  it('pays amino acids for recycling', () => {
    let state = createGame(4, DATA);
    state = advance(state, breedingTicks(state, DATA), DATA);
    const result = applyCommand(
      state,
      { type: 'recycle', cellId: state.breeding.chamber[0]!.id },
      DATA,
    );
    expect(result.state.resources.aminoAcids).toBe(DATA.breeding.recycleAminoAcids);
  });

  it('rejects commands for cells that are not in the chamber', () => {
    const state = createGame(5, DATA);
    const result = applyCommand(state, { type: 'promote', cellId: 'B-9999' }, DATA);
    expect(result).toEqual({ ok: false, state, error: 'unknownCell' });
  });

  it('breeds faster with higher proliferation, but never below the minimum', () => {
    const state = createGame(6, DATA);
    const fast = {
      ...state,
      breeding: {
        ...state.breeding,
        pair: {
          B: {
            ...state.breeding.pair.B,
            genome: { ...state.breeding.pair.B.genome, PRO: { alleles: [40, 40], mutations: [] } },
          },
          T: {
            ...state.breeding.pair.T,
            genome: { ...state.breeding.pair.T.genome, PRO: { alleles: [40, 40], mutations: [] } },
          },
        },
      },
    } as typeof state;
    expect(traitsOf(fast.breeding.pair.B, DATA).PRO).toBe(40);
    // PRO 40 only speeds breeding up by a third (M3 balancing: it was more than half).
    expect(breedingSeconds(fast, DATA)).toBeCloseTo(25 * Math.sqrt(20 / 60), 5);
    const huge = {
      ...fast,
      breeding: {
        ...fast.breeding,
        pair: {
          B: {
            ...fast.breeding.pair.B,
            genome: { ...fast.breeding.pair.B.genome, PRO: { alleles: [1e6, 1e6], mutations: [] } },
          },
          T: fast.breeding.pair.T,
        },
      },
    } as typeof state;
    expect(breedingSeconds(huge, DATA)).toBe(DATA.breeding.interval.minSeconds);
  });
});
