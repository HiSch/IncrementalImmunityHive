// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The simulation step. Systems run in a fixed order: tolerance and
 * Soma Integrity, economy and colony, breeding, auto-battle, story (other
 * battles are started by commands). A step covers `dt` ticks: 1 in the exact
 * simulation, more in the offline projection.
 */

import { breedingSystem } from './breeding';
import { colonySystem } from './colony';
import type { GameData } from './data';
import { autoBattleSystem } from './engagement';
import { Rng } from './rng';
import type { GameState } from './state';
import { storySystem } from './story';
import { toleranceSystem } from './tolerance';

function step(state: GameState, data: GameData, rng: Rng, dt: number, ahead = 0): GameState {
  let next = toleranceSystem(state, data, dt);
  next = colonySystem(next, data, dt);
  next = breedingSystem(next, data, rng, dt);
  next = autoBattleSystem(next, data, rng, ahead);
  next = { ...next, tick: next.tick + dt };
  return storySystem(next, data);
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
    next = step(next, data, rng, dt, left);
    left -= dt;
  }
  return { ...next, rngState: rng.state() };
}
