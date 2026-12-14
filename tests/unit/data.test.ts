// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import en from '../../data/i18n/en.json';
import { DataError, parseGameData } from '../../src/core/data';
import { DATA, rawData } from './helpers';

const messages = en as Record<string, string>;

describe('game data', () => {
  it('ships the six M2 traits from the game design document', () => {
    expect(DATA.traits.map((t) => t.id)).toEqual(['AFF', 'STB', 'PRO', 'LIF', 'TGT', 'TOL']);
    expect(DATA.traits.find((t) => t.id === 'TOL')?.visible).toBe(false);
  });

  it('has a name and short label for every trait and profile', () => {
    for (const t of DATA.traits) {
      expect(messages[`trait.${t.id}.name`], t.id).toBeTruthy();
      expect(messages[`trait.${t.id}.short`], t.id).toBeTruthy();
      if (t.kind === 'profile')
        for (const v of t.values) expect(messages[`profile.${v}`], v).toBeTruthy();
      if (t.kind === 'numeric' && t.unit) expect(messages[`unit.${t.unit}`], t.unit).toBeTruthy();
    }
  });

  it('rejects unknown properties', () => {
    const raw = rawData();
    raw.traits.traits[0]!.colour = 'red';
    expect(() => parseGameData(raw.traits, raw.breeding, raw.colony)).toThrow(DataError);
  });

  it('rejects a chance above 1', () => {
    const raw = rawData();
    (raw.traits.traits[0]!.mutation as { drift: { chance: number } }).drift.chance = 1.5;
    expect(() => parseGameData(raw.traits, raw.breeding, raw.colony)).toThrow(/chance/);
  });

  it('rejects a founder without an allele for every trait', () => {
    const raw = rawData();
    delete (raw.breeding.founders as { B: Record<string, unknown> }).B.AFF;
    expect(() => parseGameData(raw.traits, raw.breeding, raw.colony)).toThrow(/founders\.B\.AFF/);
  });

  it('rejects an unknown founder profile', () => {
    const raw = rawData();
    (raw.breeding.founders as { T: Record<string, unknown> }).T.TGT = ['generalist', 'fungal'];
    expect(() => parseGameData(raw.traits, raw.breeding, raw.colony)).toThrow(/fungal/);
  });

  it('rejects duplicate trait ids', () => {
    const raw = rawData();
    raw.traits.traits.push(structuredClone(raw.traits.traits[0]!));
    expect(() => parseGameData(raw.traits, raw.breeding, raw.colony)).toThrow(/duplicate/);
  });
});
