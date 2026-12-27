// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Time away (Technical Concept: "Offline progress"): exact simulation for the
 * first minutes, a coarse projection for the rest up to the cap, and a report.
 */

import { isChamberFull } from './breeding';
import type { GameData, ResourceId } from './data';
import type { GameState } from './state';
import { advance, project } from './tick';

export interface AwayReport {
  /** Seconds that were simulated (after the cap). */
  readonly seconds: number;
  /** Seconds away that were not counted because of the cap. */
  readonly cappedSeconds: number;
  /** True when part of the time was projected instead of simulated tick by tick. */
  readonly projected: boolean;
  readonly born: number;
  readonly retired: number;
  /** Battles won by auto-battle. */
  readonly victories: number;
  /** True when auto-battle ended by itself while the player was away. */
  readonly autoStopped: boolean;
  /** Cells that left the colony because of low harmony. */
  readonly defected: number;
  /** Net change of each resource. */
  readonly resources: Readonly<Record<ResourceId, number>>;
  /** True when the Selection Chamber is full at the end, so breeding waits for the player. */
  readonly chamberFull: boolean;
}

export interface AwayResult {
  readonly state: GameState;
  readonly report: AwayReport;
}

/** Settles `elapsedTicks` of time away. */
export function settleAway(state: GameState, elapsedTicks: number, data: GameData): AwayResult {
  const { tickRate, save } = data.breeding;
  const ticks = Math.max(0, Math.min(Math.floor(elapsedTicks), save.offlineCapSeconds * tickRate));
  const exact = Math.min(ticks, Math.floor(save.exactSeconds * tickRate));
  let next = advance(state, exact, data);
  next = project(next, ticks - exact, data);
  return {
    state: next,
    report: {
      seconds: ticks / tickRate,
      cappedSeconds: Math.max(0, Math.floor(elapsedTicks) - ticks) / tickRate,
      projected: ticks > exact,
      born: next.stats.born - state.stats.born,
      retired: next.stats.retired - state.stats.retired,
      victories: next.stats.victories - state.stats.victories,
      autoStopped: next.battle.autoStopped && !state.battle.autoStopped,
      defected: next.stats.defected - state.stats.defected,
      resources: {
        aminoAcids: next.resources.aminoAcids - state.resources.aminoAcids,
        cytokines: next.resources.cytokines - state.resources.cytokines,
      },
      chamberFull: isChamberFull(next, data),
    },
  };
}
