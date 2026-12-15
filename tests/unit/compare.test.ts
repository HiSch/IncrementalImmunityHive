// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { genomeFromFounder } from '../../src/core/genetics';
import type { Antibody, Lineage } from '../../src/core/state';
import { bestPicks, compareCells, formatScore } from '../../src/ui/compare';
import { DATA } from './helpers';

function cell(id: string, values: Record<string, number>, lineage: Lineage = 'B'): Antibody {
  const founder = Object.fromEntries(
    Object.entries({
      AFF: 10,
      STB: 10,
      PRO: 10,
      LIF: 40,
      TOL: 80,
      NEU: 0,
      TAG: 0,
      CMP: 0,
      ...values,
    }).map(([k, v]) => [k, [v, v]]),
  );
  return {
    id,
    lineage,
    generation: 1,
    parents: null,
    genome: genomeFromFounder({ ...founder, TGT: ['viral', 'viral'] }),
    fixed: {},
    mutationCount: 0,
    bornTick: 0,
  };
}

const parent = cell('B-0001', {});

describe('compareCells', () => {
  it('calls an offspring better when it gains and loses nothing', () => {
    const result = compareCells(cell('B-0003', { AFF: 11 }), parent, DATA);
    expect(result.verdict).toBe('better');
    expect(result.ups).toBe(1);
    expect(result.downs).toBe(0);
    expect(result.traits.find((d) => d.id === 'AFF')?.delta).toBe(1);
    expect(result.score).toBeCloseTo(0.1 / 7);
  });

  it('weighs small combat traits against a floor, so 0 → 1 is not +100 %', () => {
    const result = compareCells(cell('B-0003', { NEU: 0.5 }), parent, DATA);
    expect(result.verdict).toBe('better');
    expect(result.score).toBeCloseTo(1 / 10 / 7);
  });

  it('calls it weaker when it only loses', () => {
    expect(compareCells(cell('B-0003', { STB: 9 }), parent, DATA).verdict).toBe('worse');
  });

  it('calls it mixed when it gains and loses', () => {
    const result = compareCells(cell('B-0003', { AFF: 12, LIF: 30 }), parent, DATA);
    expect(result.verdict).toBe('mixed');
    expect(result.score).toBeCloseTo((0.2 - 0.25) / 7);
  });

  it('calls it the same when the shown values match, ignoring hidden traits', () => {
    const result = compareCells(cell('B-0003', { AFF: 10.01, TOL: 20 }), parent, DATA);
    expect(result.verdict).toBe('same');
    expect(result.traits.map((d) => d.id)).not.toContain('TOL');
  });
});

describe('bestPicks', () => {
  it('picks the highest positive score per lineage and skips weaker ones', () => {
    const tParent = cell('T-0002', {}, 'T');
    const cells = [
      cell('B-0003', { AFF: 11 }),
      cell('B-0004', { AFF: 13, LIF: 39 }),
      cell('T-0005', { PRO: 9 }, 'T'),
    ];
    const map = new Map(
      cells.map((c) => [
        c.id,
        { cell: c, cmp: compareCells(c, c.lineage === 'B' ? parent : tParent, DATA) },
      ]),
    );
    expect([...bestPicks(map)]).toEqual(['B-0004']);
  });
});

describe('formatScore', () => {
  it('shows a signed whole percent', () => {
    expect(formatScore(0.041)).toBe('+4 %');
    expect(formatScore(-0.12)).toBe('−12 %');
    expect(formatScore(0.001)).toBe('±0 %');
  });
});
