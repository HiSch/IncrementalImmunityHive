// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Sending the squad into battle and settling the result in the game state,
 * for battles the player starts and for auto-battle.
 */

import {
  familyOf,
  regionById,
  regionProgress,
  simulateBattle,
  squadFor,
  waveRewards,
  type BattleInput,
} from './battle';
import { membersIn } from './colony';
import type { GameData, RegionData } from './data';
import type { Rng } from './rng';
import type { GameState, Member, RegionProgress } from './state';
import { clampHarmony, collapse } from './tolerance';

/**
 * Fights one wave. The battle seed comes from the game's generator, so a
 * replayed command log fights the same battles. Exhausted defenders lose part
 * of their remaining lifespan; a victory pays rewards and may unlock the next
 * wave, a loss costs Soma Integrity, and at 0 Mara collapses.
 *
 * With `maxTimes` above 1 (offline projection) the battle stands for up to that
 * many equal battles: fewer when it is lost or would push Soma Integrity too low.
 */
export function fightWave(
  state: GameState,
  region: RegionData,
  wave: number,
  data: GameData,
  rng: Rng,
  maxTimes = 1,
): GameState {
  const squad = squadFor(state, data, region);
  const progress = regionProgress(state, region.id);
  const input: BattleInput = {
    region: region.id,
    wave,
    seed: rng.nextUint32(),
    squad,
    resistance: progress.resistance,
  };
  const result = simulateBattle(input, data);
  const b = data.battle;
  const family = familyOf(data, region);
  const won = result.outcome === 'victory';
  const somaLoss = result.friendlyHits * b.friendlyFire.somaLoss + (won ? 0 : b.soma.lossPerDefeat);
  const affordable =
    somaLoss > 0 ? Math.floor((state.soma - b.autoBattle.minSoma) / somaLoss) + 1 : maxTimes;
  const times = won ? Math.max(1, Math.min(maxTimes, affordable)) : 1;
  const exhausted = new Set(result.exhausted);
  const inSquad = new Set(squad.map((f) => f.id));

  const members = state.colony.members.map((m): Member => {
    if (!inSquad.has(m.cell.id)) return m;
    let next = m;
    if (exhausted.has(m.cell.id)) {
      const left = Math.max(0, m.retiresTick - state.tick);
      const kept = (1 - b.exhaustionLifespanLoss) ** times;
      const retiresTick = state.tick + Math.floor(left * kept);
      next = { ...next, retiresTick: Math.max(state.tick + 1, retiresTick) };
    }
    if (won) {
      next = {
        ...next,
        wins: next.wins + times,
        fought: next.fought.includes(family.id) ? next.fought : [...next.fought, family.id],
      };
    }
    return next;
  });

  const firstClear = won && wave > progress.cleared;
  let nextProgress: RegionProgress = progress;
  if (won) {
    let resistance = progress.resistance;
    if (family.adaptation) {
      const strongest = Object.entries(result.damageByProfile).sort((x, y) => y[1] - x[1])[0];
      if (strongest) {
        const [profile] = strongest;
        const value = Math.min(
          family.adaptation.max,
          (resistance[profile] ?? 0) + family.adaptation.perWave * times,
        );
        resistance = { ...resistance, [profile]: Math.round(value * 1000) / 1000 };
      }
    }
    const drifted =
      firstClear && family.drift !== undefined && wave % family.drift.everyWaves === 0;
    nextProgress = {
      cleared: Math.max(progress.cleared, wave),
      resistance,
      driftTick: drifted ? state.tick : progress.driftTick,
    };
  }

  const rewards = won ? waveRewards(data, region, wave) : null;
  const friendlyHits = result.friendlyHits * times;
  const soma = Math.round(Math.max(0, state.soma - somaLoss * times) * 1000) / 1000;
  const next: GameState = {
    ...state,
    soma,
    resources: rewards
      ? {
          ...state.resources,
          aminoAcids: state.resources.aminoAcids + rewards.aminoAcids * times,
        }
      : state.resources,
    antigens: rewards
      ? {
          ...state.antigens,
          [family.id]: (state.antigens[family.id] ?? 0) + rewards.antigens * times,
        }
      : state.antigens,
    colony: { ...state.colony, members },
    battle: {
      ...state.battle,
      regions: { ...state.battle.regions, [region.id]: nextProgress },
      readyTick: state.tick + recoveryTicks(data) * times,
      last: {
        input,
        tick: state.tick,
        outcome: result.outcome,
        rewards,
        firstClear,
        friendlyHits: result.friendlyHits,
        exhausted: result.exhausted.length,
      },
    },
    story: {
      ...state.story,
      harmony: clampHarmony(
        state.story.harmony - friendlyHits * data.tolerance.harmony.friendlyFireLoss,
      ),
    },
    stats: {
      ...state.stats,
      battles: state.stats.battles + times,
      victories: state.stats.victories + (won ? times : 0),
      defeats: state.stats.defeats + (won ? 0 : 1),
      friendlyFire: state.stats.friendlyFire + friendlyHits,
    },
  };
  return soma <= 0 ? collapse(next, data) : next;
}

function recoveryTicks(data: GameData): number {
  return Math.max(1, Math.round(data.battle.recoverySeconds * data.breeding.tickRate));
}

/**
 * Auto-battle repeats its wave whenever the squad is ready and Soma Integrity
 * is high enough. A lost battle ends it, so an outdated squad does no harm
 * while the player is away. `ahead` is the time the offline projection still
 * has to cover: one battle then stands for all battles of the next minutes.
 */
export function autoBattleSystem(
  state: GameState,
  data: GameData,
  rng: Rng,
  ahead: number,
): GameState {
  const { auto, readyTick } = state.battle;
  if (!auto || state.tick < readyTick) return state;
  const a = data.battle.autoBattle;
  const region = regionById(data, auto.region);
  const squad = membersIn(state, 'defender');
  if (!region || state.soma < a.minSoma || squad.length === 0) return state;
  // The battle only stands for others with the same squad, so it ends at the next retirement.
  const window = Math.min(
    ahead,
    a.projectionSeconds * data.breeding.tickRate,
    ...squad.map((m) => m.retiresTick - state.tick),
  );
  const times = Math.max(1, Math.floor(window / recoveryTicks(data)));
  const next = fightWave(state, region, auto.wave, data, rng, times);
  if (next.battle.last?.outcome === 'victory') return next;
  return { ...next, battle: { ...next.battle, auto: null, autoStopped: true } };
}
