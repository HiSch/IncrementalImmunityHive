// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Breeding system: the pair produces offspring into the Selection Chamber. */

import type { GameData } from './data';
import { express, inherit } from './genetics';
import type { Rng } from './rng';
import { cellId, type Antibody, type GameState, type Lineage } from './state';

export function traitsOf(cell: Antibody, data: GameData) {
  return express(cell.genome, data, cell.fixed);
}

/** Breeding interval in seconds: base × ref / (ref + mean speed trait of the pair), never below the minimum. */
export function breedingSeconds(state: GameState, data: GameData): number {
  const { trait, baseSeconds, proReference, minSeconds } = data.breeding.interval;
  const b = traitsOf(state.breeding.pair.B, data)[trait] as number;
  const t = traitsOf(state.breeding.pair.T, data)[trait] as number;
  const mean = (b + t) / 2;
  return Math.max(minSeconds, (baseSeconds * proReference) / (proReference + Math.max(0, mean)));
}

export function breedingTicks(state: GameState, data: GameData): number {
  return Math.max(1, Math.round(breedingSeconds(state, data) * data.breeding.tickRate));
}

export function chamberCapacity(data: GameData): number {
  return data.breeding.chamberPlaces;
}

export function isChamberFull(state: GameState, data: GameData): boolean {
  return state.breeding.chamber.length >= chamberCapacity(data);
}

function birth(state: GameState, data: GameData, rng: Rng): Antibody {
  const { pair, nextSerial } = state.breeding;
  const lineage: Lineage = rng.chance(0.5) ? 'B' : 'T';
  const child = inherit(pair.B.genome, pair.T.genome, data, rng);
  return {
    id: cellId(lineage, nextSerial),
    lineage,
    generation: Math.max(pair.B.generation, pair.T.generation) + 1,
    parents: [pair.B.id, pair.T.id],
    genome: child.genome,
    fixed: child.fixed,
    mutationCount: child.mutationCount,
    bornTick: state.tick,
  };
}

/** Advances breeding by one tick. A full chamber pauses breeding until a place is free. */
export function breedingSystem(state: GameState, data: GameData, rng: Rng): GameState {
  const needed = breedingTicks(state, data);
  const progress = state.breeding.progress + 1;
  if (progress < needed) {
    return { ...state, breeding: { ...state.breeding, progress } };
  }
  if (isChamberFull(state, data)) {
    if (state.breeding.progress === needed) return state;
    return { ...state, breeding: { ...state.breeding, progress: needed } };
  }
  const child = birth(state, data, rng);
  return {
    ...state,
    breeding: {
      ...state.breeding,
      progress: 0,
      chamber: [...state.breeding.chamber, child],
      nextSerial: state.breeding.nextSerial + 1,
    },
    stats: { ...state.stats, born: state.stats.born + 1 },
  };
}
