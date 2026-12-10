// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The fixed-rate simulation step. Systems run in a fixed order on every tick
 * (economy, breeding, colony, battle, story); milestone 2 has breeding only.
 */

import { breedingSystem } from './breeding';
import type { GameData } from './data';
import { Rng } from './rng';
import type { GameState } from './state';

type System = (state: GameState, data: GameData, rng: Rng) => GameState;

const SYSTEMS: readonly System[] = [breedingSystem];

/** Runs `ticks` simulation steps. Pure: the generator state travels inside the game state. */
export function advance(state: GameState, ticks: number, data: GameData): GameState {
  if (ticks <= 0) return state;
  const rng = new Rng(state.rngState);
  let next = state;
  for (let i = 0; i < ticks; i++) {
    for (const system of SYSTEMS) next = system(next, data, rng);
    next = { ...next, tick: next.tick + 1 };
  }
  return { ...next, rngState: rng.state() };
}
