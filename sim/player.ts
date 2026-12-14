// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Simple scripted players for the balancing simulation. They look at the game
 * every few seconds, like an attentive human, and use only player commands.
 */

import { traitsOf } from '../src/core/breeding';
import { canAfford, freeSlots, isMaxLevel, upgradeCost } from '../src/core/colony';
import { applyCommand, type Command } from '../src/core/commands';
import type { GameData, ResourceId } from '../src/core/data';
import { type Antibody, type GameState, type Role } from '../src/core/state';
import { advance } from '../src/core/tick';

export type StrategyId = 'affinity' | 'balanced';

/** How a strategy rates a cell as a parent. */
const PARENT_SCORE: Record<StrategyId, (t: Record<string, number>) => number> = {
  /** Only Affinity counts (the M2 balancing reference). */
  affinity: (t) => t.AFF!,
  /** Affinity first, but Proliferation and Stability also count. */
  balanced: (t) => t.AFF! + 0.5 * t.PRO! + 0.25 * t.STB!,
};

/** Which role a cell suits best, in the order a player would fill slots. */
const ROLE_ORDER: readonly Role[] = ['producer', 'supplier', 'defender'];

/** Buildings the player buys, cheapest first, as long as resources allow. */
const BUILD_ORDER = ['nutrientDucts', 'selectionChamber', 'signalLab', 'follicleBarracks'];

function numbers(cell: Antibody, data: GameData): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(traitsOf(cell, data))) if (typeof v === 'number') out[k] = v;
  return out;
}

function run(state: GameState, command: Command, data: GameData): GameState {
  return applyCommand(state, command, data).state;
}

/** One look at the game: decide on every offspring, then buy upgrades. */
export function decide(state: GameState, data: GameData, strategy: StrategyId): GameState {
  const score = PARENT_SCORE[strategy];
  const chamber = [...state.breeding.chamber].sort(
    (a, b) => score(numbers(b, data)) - score(numbers(a, data)),
  );
  const promoted = new Set<string>();
  let next = state;
  for (const cell of chamber) {
    const parent = next.breeding.pair[cell.lineage];
    if (!promoted.has(cell.lineage) && score(numbers(cell, data)) > score(numbers(parent, data))) {
      promoted.add(cell.lineage);
      next = run(next, { type: 'promote', cellId: cell.id }, data);
      continue;
    }
    const role = ROLE_ORDER.find(
      (r) => freeSlots(next, data, r) > 0 && (r !== 'supplier' || next.resources.cytokines < 50),
    );
    next = run(
      next,
      role ? { type: 'assign', cellId: cell.id, role } : { type: 'recycle', cellId: cell.id },
      data,
    );
  }
  for (let bought = true; bought;) {
    bought = false;
    const options = data.colony.buildings
      .filter((b) => BUILD_ORDER.includes(b.id) && !isMaxLevel(next, b))
      // Cytokines have few uses before battles arrive, so two supplier slots are enough.
      .filter((b) => b.slot !== 'supplier' || (next.colony.buildings[b.id] ?? 0) < 2)
      .map((b) => ({ b, cost: upgradeCost(next, b) }))
      .filter(({ cost }) => canAfford(next.resources, cost))
      .sort((x, y) => total(x.cost) - total(y.cost));
    const choice = options[0];
    if (choice) {
      next = run(next, { type: 'upgrade', buildingId: choice.b.id }, data);
      bought = true;
    }
  }
  return next;
}

function total(cost: Partial<Record<ResourceId, number>>): number {
  return (cost.aminoAcids ?? 0) + 10 * (cost.cytokines ?? 0);
}

export interface Snapshot {
  readonly seconds: number;
  readonly pairAFF: number;
  readonly pairPRO: number;
  readonly pairTOL: number;
  readonly aminoAcids: number;
  readonly cytokines: number;
  readonly members: number;
  readonly born: number;
  readonly buildings: Readonly<Record<string, number>>;
}

export function snapshot(state: GameState, data: GameData): Snapshot {
  const b = numbers(state.breeding.pair.B, data);
  const t = numbers(state.breeding.pair.T, data);
  return {
    seconds: state.tick / data.breeding.tickRate,
    pairAFF: (b.AFF! + t.AFF!) / 2,
    pairPRO: (b.PRO! + t.PRO!) / 2,
    pairTOL: (b.TOL! + t.TOL!) / 2,
    aminoAcids: state.resources.aminoAcids,
    cytokines: state.resources.cytokines,
    members: state.colony.members.length,
    born: state.stats.born,
    buildings: state.colony.buildings,
  };
}

/** Plays `seconds` of game time and calls `observe` every `everySeconds`. */
export function play(
  initial: GameState,
  data: GameData,
  options: {
    readonly seconds: number;
    readonly strategy: StrategyId;
    readonly lookSeconds?: number;
    readonly observe?: (state: GameState) => void;
  },
): GameState {
  const step = Math.round((options.lookSeconds ?? 5) * data.breeding.tickRate);
  const end = initial.tick + Math.round(options.seconds * data.breeding.tickRate);
  let state = initial;
  while (state.tick < end) {
    state = advance(state, Math.min(step, end - state.tick), data);
    state = decide(state, data, options.strategy);
    options.observe?.(state);
  }
  return state;
}
