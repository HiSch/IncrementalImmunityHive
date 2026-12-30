// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Hidden tolerance (GDD: "Hidden tolerance"): the colony's harmony follows the
 * self-tolerance of its cells, and low harmony causes symptoms: slower
 * production, a draining Soma Integrity and cells that leave. At Soma
 * Integrity 0 Mara collapses.
 */

import type { GameData, HarmonyStateData } from './data';
import { express } from './genetics';
import type { Antibody, GameState } from './state';

export type ToleranceBand = 'low' | 'medium' | 'high';

/** The symptoms at the current harmony. */
export function harmonyState(state: GameState, data: GameData): HarmonyStateData {
  const { states } = data.tolerance;
  return states.find((s) => state.story.harmony >= s.from) ?? states[states.length - 1]!;
}

export function toleranceOf(cell: Antibody, data: GameData): number {
  return express(cell.genome, data, cell.fixed)[data.battle.traits.tolerance] as number;
}

/** What the Screening Station shows for a cell. */
export function toleranceBand(cell: Antibody, data: GameData): ToleranceBand {
  const value = toleranceOf(cell, data);
  const { medium, high } = data.tolerance.bands;
  return value >= high ? 'high' : value >= medium ? 'medium' : 'low';
}

/**
 * Whether a cell is clearly more (1) or less (−1) tolerant than its parent. The
 * Screening Station shows it next to the band, so selection can lead a line out
 * of the low band, where every offspring would look the same.
 */
export function toleranceTrend(cell: Antibody, parent: Antibody, data: GameData): -1 | 0 | 1 {
  const change = toleranceOf(cell, data) - toleranceOf(parent, data);
  const { trendStep } = data.tolerance.bands;
  return change >= trendStep ? 1 : change <= -trendStep ? -1 : 0;
}

/** True once the Screening Station is built. */
export function isScreened(state: GameState, data: GameData): boolean {
  const station = data.colony.buildings.find((b) => b.slot === 'screening')!;
  return station.start + (state.colony.buildings[station.id] ?? 0) > 0;
}

/** Mean self-tolerance of all assigned cells; Vela and Thal count several times. */
export function meanTolerance(state: GameState, data: GameData): number {
  const { pairWeight } = data.tolerance.harmony;
  const { B, T } = state.breeding.pair;
  let sum = pairWeight * (toleranceOf(B, data) + toleranceOf(T, data));
  let weight = 2 * pairWeight;
  for (const m of state.colony.members) {
    sum += toleranceOf(m.cell, data);
    weight += 1;
  }
  return weight > 0 ? sum / weight : state.story.harmony;
}

/** How often an interval of `seconds` ends within the next `dt` ticks. */
function intervals(state: GameState, data: GameData, dt: number, seconds: number): number {
  const length = Math.max(1, Math.round(seconds * data.breeding.tickRate));
  return Math.floor((state.tick + dt) / length) - Math.floor(state.tick / length);
}

function moveHarmony(state: GameState, data: GameData, dt: number): GameState {
  const { everySeconds, share } = data.tolerance.harmony;
  const times = intervals(state, data, dt, everySeconds);
  if (times === 0) return state;
  const mean = meanTolerance(state, data);
  const harmony = mean + (state.story.harmony - mean) * (1 - share) ** times;
  return { ...state, story: { ...state.story, harmony: clampHarmony(harmony) } };
}

export function clampHarmony(value: number): number {
  return Math.min(100, Math.max(0, value));
}

/** Soma Integrity regenerates up to its maximum, or drains down to a floor while harmony is low. */
function moveSoma(state: GameState, data: GameData, dt: number): GameState {
  const { max, regenPerMinute } = data.battle.soma;
  const effect = harmonyState(state, data);
  const perMinute = regenPerMinute * effect.somaPerMinuteFactor - effect.somaDrainPerMinute;
  const floor = Math.min(state.soma, data.tolerance.somaDrainFloor);
  const change = (perMinute * dt) / (60 * data.breeding.tickRate);
  const soma = Math.min(max, Math.max(floor, state.soma + change));
  return soma === state.soma ? state : { ...state, soma };
}

/** In a flare the least tolerant cells leave the colony, one per interval. */
function defect(state: GameState, data: GameData, dt: number): GameState {
  const { defection } = harmonyState(state, data);
  if (!defection) return state;
  const times = intervals(state, data, dt, defection.everySeconds);
  if (times === 0) return state;
  const leaving = state.colony.members
    .map((m) => ({ id: m.cell.id, tolerance: toleranceOf(m.cell, data) }))
    .filter((m) => m.tolerance < defection.belowTolerance)
    .sort((a, b) => a.tolerance - b.tolerance)
    .slice(0, times)
    .map((m) => m.id);
  if (leaving.length === 0) return state;
  return {
    ...state,
    colony: {
      ...state.colony,
      members: state.colony.members.filter((m) => !leaving.includes(m.cell.id)),
    },
    stats: { ...state.stats, defected: state.stats.defected + leaving.length },
  };
}

export function toleranceSystem(state: GameState, data: GameData, dt: number): GameState {
  return defect(moveSoma(moveHarmony(state, data, dt), data, dt), data, dt);
}

/**
 * Mara collapses at Soma Integrity 0: the squad stands down while she rests,
 * part of the resources is spent on her recovery, and harmony recovers part of
 * the way to its start value. Breeding, cells, chambers and progress stay.
 */
export function collapse(state: GameState, data: GameData): GameState {
  const c = data.tolerance.collapse;
  const { harmony } = state.story;
  const start = data.tolerance.harmony.start;
  const restUntil = state.tick + Math.round(c.restSeconds * data.breeding.tickRate);
  return {
    ...state,
    soma: Math.min(data.battle.soma.max, c.somaAfter),
    resources: {
      aminoAcids: state.resources.aminoAcids * (1 - c.resourceLoss),
      cytokines: Math.floor(state.resources.cytokines * (1 - c.resourceLoss)),
    },
    battle: {
      ...state.battle,
      readyTick: Math.max(state.battle.readyTick, restUntil),
      auto: null,
      autoStopped: state.battle.auto !== null || state.battle.autoStopped,
    },
    story: {
      ...state.story,
      harmony: clampHarmony(harmony + Math.max(0, start - harmony) * c.harmonyRecovery),
      restUntil,
    },
    stats: { ...state.stats, collapses: state.stats.collapses + 1 },
  };
}
