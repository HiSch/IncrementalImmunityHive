// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import breeding from '../../data/breeding.json';
import colony from '../../data/colony.json';
import traits from '../../data/traits.json';
import { parseGameData, type GameData } from '../../src/core/data';

export const DATA: GameData = parseGameData(traits, breeding, colony);

/** Deep copy of the raw data files, for tests that change values. */
export function rawData() {
  return {
    traits: structuredClone(traits) as Record<string, unknown> & {
      traits: Record<string, unknown>[];
    },
    breeding: structuredClone(breeding) as Record<string, unknown>,
    colony: structuredClone(colony) as Record<string, unknown>,
  };
}

/** The real data with every mutation chance set to `chance`. */
export function dataWithMutationChance(chance: number): GameData {
  const raw = rawData();
  for (const t of raw.traits.traits) {
    const mutation = t.mutation as Record<string, { chance: number }>;
    for (const m of Object.values(mutation)) m.chance = chance;
  }
  return parseGameData(raw.traits, raw.breeding, raw.colony);
}
