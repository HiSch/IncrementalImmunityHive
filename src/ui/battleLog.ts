// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Replaying a battle result for the text log: hit points of every unit and
 * the log lines up to a moment of the battle. Pure functions, no UI.
 */

import type { BattleEvent, BattleResult, UnitInfo } from '../core/battle';
import { formatValue } from './format';
import { t } from './i18n';

export interface UnitState {
  readonly index: number;
  readonly info: UnitInfo;
  readonly hp: number;
  /** Viruses inside a cell cannot be hit. */
  readonly hidden: boolean;
}

/** Hit points of every unit that has entered the battle by tick `tick`. */
export function unitsAt(result: BattleResult, tick: number): UnitState[] {
  const hp = result.units.map((u) => u.maxHp);
  for (const e of result.events) {
    if (e.t > tick) break;
    if (e.hp !== undefined && e.b !== undefined) hp[e.b] = e.hp;
  }
  return result.units
    .map((info, index) => ({
      index,
      info,
      hp: hp[index]!,
      hidden:
        info.hiding !== undefined &&
        hp[index]! > 0 &&
        (tick + info.hiding.offset) % info.hiding.cycle >= info.hiding.exposed,
    }))
    .filter((u) => u.info.spawnTick <= tick);
}

/** A unit's display name: the cell id, or the enemy name with its number. */
export function unitName(info: UnitInfo): string {
  if (info.side === 'squad') return info.name;
  return t('battle.enemyNumbered', { name: t(`enemy.${info.name}.name`), number: info.number });
}

export interface LogLine {
  readonly key: string;
  readonly t: number;
  readonly text: string;
  /** Friendly fire and exhaustion are warnings; destroyed enemies are good news. */
  readonly tone: 'plain' | 'bad' | 'good';
}

function line(result: BattleResult, e: BattleEvent, i: number, tissue: string): LogLine {
  const a = result.units[e.a]!;
  const b = e.b === undefined ? undefined : result.units[e.b];
  const params = {
    actor: unitName(a),
    target: b ? unitName(b) : '',
    amount: formatValue(e.amount ?? 0),
    isotype: a.isotype ?? '',
    tissue,
  };
  const neutralizedBoss = e.kind === 'neutralize' && b?.role === 'boss';
  const key = neutralizedBoss ? 'battle.log.neutralizeBoss' : `battle.log.${e.kind}`;
  const tone =
    e.kind === 'self' || e.kind === 'exhausted'
      ? 'bad'
      : e.kind === 'defeated' || e.kind === 'neutralize'
        ? 'good'
        : 'plain';
  return { key: `${i}`, t: e.t, text: t(key, params), tone };
}

/** The last `limit` log lines up to tick `tick`, oldest first. */
export function logAt(
  result: BattleResult,
  tick: number,
  limit: number,
  tissue: string,
): LogLine[] {
  let end = 0;
  while (end < result.events.length && result.events[end]!.t <= tick) end++;
  const start = Math.max(0, end - limit);
  const lines: LogLine[] = [];
  for (let i = start; i < end; i++) lines.push(line(result, result.events[i]!, i, tissue));
  return lines;
}
