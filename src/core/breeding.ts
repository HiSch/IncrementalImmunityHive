// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Breeding system: the pair produces offspring into the Selection Chamber. */

import type { GameData } from './data';
import { express, inherit } from './genetics';
import type { Rng } from './rng';
import { harmonyState } from './tolerance';
import { cellId, type Antibody, type GameState, type Lineage } from './state';

export function traitsOf(cell: Antibody, data: GameData) {
  return express(cell.genome, data, cell.fixed);
}

/**
 * Breeding interval in seconds: base × (ref / (ref + mean speed trait of the pair))^exponent,
 * never below the minimum. A harmony crisis slows it down.
 */
export function breedingSeconds(state: GameState, data: GameData): number {
  const { trait, baseSeconds, proReference, exponent, minSeconds } = data.breeding.interval;
  const b = traitsOf(state.breeding.pair.B, data)[trait] as number;
  const t = traitsOf(state.breeding.pair.T, data)[trait] as number;
  const mean = (b + t) / 2;
  const speed = (proReference / (proReference + Math.max(0, mean))) ** exponent;
  return Math.max(minSeconds, baseSeconds * speed) / harmonyState(state, data).breedingFactor;
}

export function breedingTicks(state: GameState, data: GameData): number {
  return Math.max(1, Math.round(breedingSeconds(state, data) * data.breeding.tickRate));
}

/** Places in the Selection Chamber: the chamber building's start value plus its level. */
export function chamberCapacity(state: GameState, data: GameData): number {
  const chamber = data.colony.buildings.find((b) => b.slot === 'chamber')!;
  return chamber.start + (state.colony.buildings[chamber.id] ?? 0);
}

export function isChamberFull(state: GameState, data: GameData): boolean {
  return state.breeding.chamber.length >= chamberCapacity(state, data);
}

function birth(state: GameState, data: GameData, rng: Rng): Antibody {
  const { pair, nextSerial, priming } = state.breeding;
  const lineage: Lineage = rng.chance(0.5) ? 'B' : 'T';
  const child = inherit(
    pair.B.genome,
    pair.T.genome,
    data,
    rng,
    priming
      ? {
          trait: data.battle.traits.profile,
          value: priming.family,
          chance: data.battle.priming.flipChance,
        }
      : undefined,
  );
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

/**
 * Advances breeding by `dt` ticks; a large step can hold several births.
 * A full chamber pauses breeding with the next offspring ready, until a place is free.
 */
export function breedingSystem(state: GameState, data: GameData, rng: Rng, dt: number): GameState {
  const needed = breedingTicks(state, data);
  // Progress never carries more than one waiting offspring into a step.
  let progress = Math.min(state.breeding.progress, needed - 1) + dt;
  if (progress < needed) {
    return { ...state, breeding: { ...state.breeding, progress } };
  }
  let next = state;
  while (progress >= needed) {
    if (isChamberFull(next, data)) {
      progress = needed;
      break;
    }
    const child = birth(next, data, rng);
    progress -= needed;
    const priming = next.breeding.priming;
    next = {
      ...next,
      breeding: {
        ...next.breeding,
        chamber: [...next.breeding.chamber, child],
        nextSerial: next.breeding.nextSerial + 1,
        priming: priming && priming.left > 1 ? { ...priming, left: priming.left - 1 } : null,
      },
      stats: { ...next.stats, born: next.stats.born + 1 },
    };
  }
  if (next === state && state.breeding.progress === progress) return state;
  return { ...next, breeding: { ...next.breeding, progress } };
}
