// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The simulation step. Systems run in a fixed order (Soma Integrity, economy and
 * colony, then breeding; battles are started by commands, story follows later). Every system takes
 * `dt`, the number of ticks a step covers: 1 for the exact simulation, larger
 * for the offline projection.
 */

import { breedingSystem } from './breeding';
import { colonySystem } from './colony';
import type { GameData } from './data';
import { Rng } from './rng';
import type { GameState } from './state';

/** Soma Integrity regenerates slowly up to its maximum. */
function somaSystem(state: GameState, data: GameData, dt: number): GameState {
  const { max, regenPerMinute } = data.battle.soma;
  if (state.soma >= max) return state;
  const soma = state.soma + (regenPerMinute * dt) / (60 * data.breeding.tickRate);
  return { ...state, soma: Math.min(max, soma) };
}

function step(state: GameState, data: GameData, rng: Rng, dt: number): GameState {
  let next = somaSystem(state, data, dt);
  next = colonySystem(next, data, dt);
  next = breedingSystem(next, data, rng, dt);
  return { ...next, tick: next.tick + dt };
}

/** Runs `ticks` exact simulation steps. Pure: the generator state travels inside the game state. */
export function advance(state: GameState, ticks: number, data: GameData): GameState {
  if (ticks <= 0) return state;
  const rng = new Rng(state.rngState);
  let next = state;
  for (let i = 0; i < ticks; i++) next = step(next, data, rng, 1);
  return { ...next, rngState: rng.state() };
}

/**
 * Covers `ticks` in coarse steps of `stepTicks` (offline projection). Production,
 * supply, ageing and breeding are settled per step instead of per tick, which is
 * close to the exact result and fast enough for a full day away.
 */
export function project(
  state: GameState,
  ticks: number,
  data: GameData,
  stepTicks = Math.round(data.breeding.save.projectionStepSeconds * data.breeding.tickRate),
): GameState {
  if (ticks <= 0) return state;
  const rng = new Rng(state.rngState);
  let next = state;
  let left = ticks;
  while (left > 0) {
    const dt = Math.min(Math.max(1, stepTicks), left);
    next = step(next, data, rng, dt);
    left -= dt;
  }
  return { ...next, rngState: rng.state() };
}
