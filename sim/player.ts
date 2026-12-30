// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Simple scripted players for the balancing simulation. They look at the game
 * every few seconds, like an attentive human, and use only player commands.
 */

import { highestWave, isUnlocked, regionProgress, unlockedRegions } from '../src/core/battle';
import { breedingSeconds, traitsOf } from '../src/core/breeding';
import { canAfford, freeSlots, isMaxLevel, membersIn, upgradeCost } from '../src/core/colony';
import { applyCommand, type Command } from '../src/core/commands';
import type { GameData, ResourceId } from '../src/core/data';
import type { Antibody, GameState, Role } from '../src/core/state';
import { advance } from '../src/core/tick';
import { isScreened, toleranceBand, toleranceTrend } from '../src/core/tolerance';

export type StrategyId = 'affinity' | 'balanced' | 'proliferation' | 'careful';

/** How a strategy rates a cell as a parent; `family` is the enemy family of the current region. */
const PARENT_SCORE: Record<StrategyId, (cell: Antibody, data: GameData, family: string) => number> =
  {
    /** Only Affinity counts (the M2 balancing reference). */
    affinity: (cell, data) => numbers(cell, data).AFF!,
    /** Affinity first, Proliferation and Stability also count, and the matching profile. */
    balanced: (cell, data, family) => {
      const t = numbers(cell, data);
      const match = traitsOf(cell, data).TGT === family ? 1.3 : 1;
      return (t.AFF! + 0.5 * t.PRO! + 0.25 * t.STB!) * match;
    },
    /** Proliferation as important as Affinity: the fastest way to lose tolerance. */
    proliferation: (cell, data) => numbers(cell, data).AFF! + 1.5 * numbers(cell, data).PRO!,
    /** Like balanced; `decide` also heeds the bands of the Screening Station. */
    careful: (cell, data, family) => PARENT_SCORE.balanced(cell, data, family),
  };

/** How much a careful player discounts a parent by its tolerance band. */
const BAND_FACTOR = { low: 0.5, medium: 0.9, high: 1 } as const;

/** The order a player fills slots: the squad first once battles matter, then the economy. */
const ROLE_ORDER: readonly Role[] = ['defender', 'producer', 'supplier'];

/** After a lost attempt at a new wave, the player farms cleared waves this long before retrying. */
const RETRY_SECONDS = 180;

/** Buildings the player buys, cheapest first, as long as resources allow. */
const BUILD_ORDER = [
  'nutrientDucts',
  'selectionChamber',
  'signalLab',
  'follicleBarracks',
  'screeningStation',
];

function numbers(cell: Antibody, data: GameData): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(traitsOf(cell, data))) if (typeof v === 'number') out[k] = v;
  return out;
}

function run(state: GameState, command: Command, data: GameData): GameState {
  return applyCommand(state, command, data).state;
}

/** One look at the game: decide on every offspring, then buy upgrades. */
export function decide(
  state: GameState,
  data: GameData,
  strategy: StrategyId,
  memory: Memory = newMemory(),
): GameState {
  const region = currentRegion(state, data);
  const heedsBands = strategy === 'careful' && isScreened(state, data);
  const score = (cell: Antibody) =>
    PARENT_SCORE[strategy](cell, data, region.family) *
    (heedsBands ? BAND_FACTOR[toleranceBand(cell, data)] : 1);
  const chamber = [...state.breeding.chamber].sort((a, b) => score(b) - score(a));
  const promoted = new Set<string>();
  let next = state;
  for (const cell of chamber) {
    const parent = next.breeding.pair[cell.lineage];
    // Out of the low band: any more tolerant offspring that is not much weaker.
    const heals =
      heedsBands &&
      toleranceBand(parent, data) === 'low' &&
      toleranceTrend(cell, parent, data) === 1 &&
      score(cell) > 0.75 * score(parent);
    const harms =
      heedsBands && toleranceBand(cell, data) === 'low' && toleranceTrend(cell, parent, data) < 1;
    if (!promoted.has(cell.lineage) && !harms && (heals || score(cell) > score(parent))) {
      promoted.add(cell.lineage);
      next = run(next, { type: 'promote', cellId: cell.id }, data);
      continue;
    }
    // A clearly stronger cell replaces the weakest defender.
    if (freeSlots(next, data, 'defender') === 0) {
      const weakest = [...membersIn(next, 'defender')].sort(
        (a, b) => numbers(a.cell, data).AFF! - numbers(b.cell, data).AFF!,
      )[0];
      if (weakest && numbers(cell, data).AFF! > numbers(weakest.cell, data).AFF! * 1.15) {
        next = run(next, { type: 'release', cellId: weakest.cell.id }, data);
      }
    }
    if (heedsBands && toleranceBand(cell, data) === 'low') {
      next = run(next, { type: 'recycle', cellId: cell.id }, data);
      continue;
    }
    const role = ROLE_ORDER.find(
      (r) => freeSlots(next, data, r) > 0 && (r !== 'supplier' || next.resources.cytokines < 200),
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
      .filter((b) => isUnlocked(next, b.unlock))
      .map((b) => ({ b, cost: upgradeCost(next, b) }))
      .filter(({ cost }) => canAfford(next.resources, cost))
      .sort((x, y) => total(x.cost) - total(y.cost));
    const choice = options[0];
    if (choice) {
      next = run(next, { type: 'upgrade', buildingId: choice.b.id }, data);
      bought = true;
    }
  }
  next = prime(next, data, region.family);
  // Once the station explains why, a careful player lets Mara recover instead of
  // fighting her into a collapse.
  if (heedsBands && next.soma < data.battle.autoBattle.minSoma) return next;
  return fight(next, data, memory);
}

/** The newest region the player has opened. */
function currentRegion(state: GameState, data: GameData) {
  const regions = unlockedRegions(state, data);
  return regions[regions.length - 1]!;
}

/** Primes Thal towards the current enemy while the pair does not carry that profile yet. */
function prime(state: GameState, data: GameData, family: string): GameState {
  if (state.breeding.priming) return state;
  const { B, T } = state.breeding.pair;
  if (traitsOf(B, data).TGT === family && traitsOf(T, data).TGT === family) return state;
  const result = applyCommand(state, { type: 'prime', family }, data);
  return result.ok ? result.state : state;
}

/** What the player remembers between looks. */
export interface Memory {
  /** Tick of the last lost attempt at a new wave, per "region:wave". */
  readonly lostAt: Map<string, number>;
}

export function newMemory(): Memory {
  return { lostAt: new Map() };
}

/** Tries the next wave; after a recent loss there, farms the highest cleared wave instead. */
function fight(state: GameState, data: GameData, memory: Memory): GameState {
  if (state.tick < state.battle.readyTick || membersIn(state, 'defender').length === 0)
    return state;
  const region = currentRegion(state, data);
  const next = highestWave(state, region);
  const cleared = regionProgress(state, region.id).cleared;
  const key = `${region.id}:${next}`;
  const lost = memory.lostAt.get(key);
  const recentLoss =
    next > cleared &&
    lost !== undefined &&
    state.tick - lost < RETRY_SECONDS * data.breeding.tickRate;
  if (recentLoss && cleared === 0) return state;
  // While waiting to retry, farm a wave the squad beats comfortably.
  const wave = recentLoss ? Math.max(1, cleared - 1) : next;
  const result = applyCommand(state, { type: 'battle', region: region.id, wave }, data);
  if (!result.ok) return state;
  if (wave === next && result.state.battle.last?.outcome !== 'victory') {
    memory.lostAt.set(key, state.tick);
  }
  return result.state;
}

function cheapestUpgrade(state: GameState, data: GameData): number {
  const costs = data.colony.buildings
    .filter((b) => !isMaxLevel(state, b) && isUnlocked(state, b.unlock))
    .map((b) => upgradeCost(state, b).aminoAcids ?? 0);
  return Math.max(1, Math.min(...costs));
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
  /** Waves cleared over all regions. */
  readonly cleared: number;
  readonly soma: number;
  readonly harmony: number;
  readonly collapses: number;
  readonly defected: number;
  readonly antigens: number;
  readonly friendlyFire: number;
  readonly battles: number;
  readonly victories: number;
  /** Amino acids on hand divided by the cheapest unlocked upgrade: above ~2 means nothing to spend on. */
  readonly aaPerUpgrade: number;
  readonly breedSeconds: number;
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
    cleared: Object.values(state.battle.regions).reduce((sum, r) => sum + r.cleared, 0),
    soma: state.soma,
    harmony: state.story.harmony,
    collapses: state.stats.collapses,
    defected: state.stats.defected,
    antigens: Object.values(state.antigens).reduce((sum, n) => sum + n, 0),
    friendlyFire: state.stats.friendlyFire,
    battles: state.stats.battles,
    victories: state.stats.victories,
    aaPerUpgrade: state.resources.aminoAcids / cheapestUpgrade(state, data),
    breedSeconds: breedingSeconds(state, data),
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
  const memory = newMemory();
  while (state.tick < end) {
    state = advance(state, Math.min(step, end - state.tick), data);
    state = decide(state, data, options.strategy, memory);
    options.observe?.(state);
  }
  return state;
}
