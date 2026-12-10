// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import type { NumericTrait, ProfileTrait } from '../../src/core/data';
import {
  express,
  expressNumeric,
  expressProfile,
  genomeFromFounder,
  inherit,
} from '../../src/core/genetics';
import { Rng } from '../../src/core/rng';
import { DATA, dataWithMutationChance } from './helpers';

const numeric = (expression: NumericTrait['expression']): NumericTrait => ({
  id: 'XXX',
  kind: 'numeric',
  expression,
  visible: true,
  min: 0,
  unit: '',
  mutation: {},
});

const profile = DATA.traits.find((t) => t.id === 'TGT') as ProfileTrait;
const vela = genomeFromFounder(DATA.breeding.founders.B);
const thal = genomeFromFounder(DATA.breeding.founders.T);

describe('expression', () => {
  it('follows the mean, additive and weakest-allele rules', () => {
    expect(expressNumeric(numeric('mean'), 8, 9)).toBe(8.5);
    expect(expressNumeric(numeric('additive'), 1, 3)).toBe(4);
    expect(expressNumeric(numeric('weakest'), 82, 78)).toBe(78);
  });

  it('lets a specialist profile beat the generalist', () => {
    expect(expressProfile(profile, 'generalist', 'viral', false)).toBe('viral');
    expect(expressProfile(profile, 'bacterial', 'generalist', true)).toBe('bacterial');
    expect(expressProfile(profile, 'generalist', 'generalist', true)).toBe('generalist');
    expect(expressProfile(profile, 'viral', 'bacterial', false)).toBe('viral');
    expect(expressProfile(profile, 'viral', 'bacterial', true)).toBe('bacterial');
  });

  it('expresses the founders as in the game design document', () => {
    expect(express(vela, DATA)).toEqual({
      AFF: 8.5,
      STB: 8,
      PRO: 8,
      LIF: 37.5,
      TGT: 'viral',
      TOL: 78,
    });
    expect(express(thal, DATA)).toEqual({
      AFF: 8,
      STB: 9,
      PRO: 8,
      LIF: 37.5,
      TGT: 'generalist',
      TOL: 76,
    });
  });
});

describe('inheritance', () => {
  it('takes one allele from each parent when nothing mutates', () => {
    const data = dataWithMutationChance(0);
    const rng = Rng.fromSeed(3);
    for (let i = 0; i < 50; i++) {
      const child = inherit(vela, thal, data, rng);
      expect(child.mutationCount).toBe(0);
      for (const t of data.traits) {
        const [a, b] = child.genome[t.id]!.alleles;
        expect(vela[t.id]!.alleles).toContain(a);
        expect(thal[t.id]!.alleles).toContain(b);
      }
    }
  });

  it('charges tolerance for every mutation and keeps it within 0–100', () => {
    const data = dataWithMutationChance(1);
    const rng = Rng.fromSeed(9);
    let genome = vela;
    for (let generation = 0; generation < 30; generation++) {
      const child = inherit(genome, thal, data, rng);
      // AFF, STB, PRO, LIF and TGT mutate on both alleles: 10 costly mutations; TOL shifts cost nothing.
      expect(child.mutationCount).toBe(10);
      for (const allele of child.genome.TOL!.alleles) {
        expect(allele).toBeGreaterThanOrEqual(0);
        expect(allele).toBeLessThanOrEqual(100);
      }
      genome = child.genome;
    }
    expect(express(genome, data).TOL).toBeLessThan(20);
  });

  it('keeps the mutation rate near the data values', () => {
    const rng = Rng.fromSeed(11);
    let mutations = 0;
    const births = 4000;
    for (let i = 0; i < births; i++) mutations += inherit(vela, thal, DATA, rng).mutationCount;
    // 4 numeric genes × 2 alleles × 6.5 % + TGT 2 × 2 % = 0.56 costly mutations per birth.
    expect(mutations / births).toBeGreaterThan(0.5);
    expect(mutations / births).toBeLessThan(0.62);
  });

  it('is deterministic for the same generator state', () => {
    const a = inherit(vela, thal, DATA, Rng.fromSeed(5));
    const b = inherit(vela, thal, DATA, Rng.fromSeed(5));
    expect(a).toEqual(b);
  });
});
