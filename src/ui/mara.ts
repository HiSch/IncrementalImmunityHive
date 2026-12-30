// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { regionProgress } from '../core/battle';
import type { GameData } from '../core/data';
import type { GameState } from '../core/state';
import { harmonyState } from '../core/tolerance';
import { formatDuration } from './format';
import { t } from './i18n';

/** Below this Soma Integrity Mara looks worn out, and the header marks the value. */
export const LOW_SOMA = 50;

/** Text key of Mara's condition: the only place where hidden harmony shows. */
export function maraKey(state: GameState, data: GameData): string {
  if (state.tick < state.story.restUntil) return 'mara.resting';
  const { id } = harmonyState(state, data);
  if (id !== 'balanced') return `mara.${id}`;
  if (state.soma < LOW_SOMA) return 'mara.weak';
  if (state.story.flags.act1Complete) return 'mara.atSea';
  const { cleared } = regionProgress(state, 'airways');
  return cleared >= 8
    ? 'mara.feverish'
    : cleared >= 3
      ? 'mara.harbour'
      : cleared >= 1
        ? 'mara.sniffles'
        : 'mara.start';
}

export function maraText(state: GameState, data: GameData): string {
  const rest = Math.max(0, state.story.restUntil - state.tick) / data.breeding.tickRate;
  return t(maraKey(state, data), { time: formatDuration(rest) });
}
