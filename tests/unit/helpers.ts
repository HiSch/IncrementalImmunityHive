// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import battle from '../../data/battle.json';
import breeding from '../../data/breeding.json';
import colony from '../../data/colony.json';
import pathogens from '../../data/pathogens.json';
import story from '../../data/story.json';
import tolerance from '../../data/tolerance.json';
import traits from '../../data/traits.json';
import { parseGameData, type GameData } from '../../src/core/data';
import type { GameState } from '../../src/core/state';

export const DATA: GameData = parseGameData({
  traits,
  breeding,
  colony,
  battle,
  pathogens,
  tolerance,
  story,
});

/** The state with `cleared` waves of `region` won, e.g. to unlock chambers. */
export function withProgress(state: GameState, region = 'airways', cleared = 15): GameState {
  return {
    ...state,
    battle: {
      ...state.battle,
      regions: { ...state.battle.regions, [region]: { cleared, resistance: {}, driftTick: 0 } },
    },
  };
}

/** Deep copy of the raw data files, for tests that change values. */
export function rawData() {
  return {
    traits: structuredClone(traits) as Record<string, unknown> & {
      traits: Record<string, unknown>[];
    },
    breeding: structuredClone(breeding) as Record<string, unknown>,
    colony: structuredClone(colony) as Record<string, unknown>,
    battle: structuredClone(battle) as Record<string, unknown>,
    pathogens: structuredClone(pathogens) as Record<string, unknown> & {
      regions: Record<string, unknown>[];
    },
    tolerance: structuredClone(tolerance) as Record<string, unknown>,
    story: structuredClone(story) as Record<string, unknown> & {
      events: Record<string, unknown>[];
      goals: Record<string, unknown>[];
    },
  };
}

/** The real data with every mutation chance set to `chance`. */
export function dataWithMutationChance(chance: number): GameData {
  const raw = rawData();
  for (const t of raw.traits.traits) {
    const mutation = t.mutation as Record<string, { chance: number }>;
    for (const m of Object.values(mutation)) m.chance = chance;
  }
  return parseGameData(raw);
}
