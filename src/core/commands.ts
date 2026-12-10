// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Player commands. Every command is a plain serialisable object, so a session
 * can be replayed from a seed and a list of commands.
 */

import type { GameData } from './data';
import type { GameState } from './state';

export type Command =
  /** Replace Vela (B cell) or Thal (T cell) with an offspring of the same lineage. */
  | { readonly type: 'promote'; readonly cellId: string }
  /** Break an offspring down into amino acids. */
  | { readonly type: 'recycle'; readonly cellId: string };

export type CommandError = 'unknownCell';

export type CommandResult =
  | { readonly ok: true; readonly state: GameState }
  | { readonly ok: false; readonly state: GameState; readonly error: CommandError };

function withoutCell(state: GameState, cellId: string) {
  const index = state.breeding.chamber.findIndex((c) => c.id === cellId);
  if (index < 0) return null;
  const chamber = state.breeding.chamber.filter((_, i) => i !== index);
  return { cell: state.breeding.chamber[index]!, chamber };
}

export function applyCommand(state: GameState, command: Command, data: GameData): CommandResult {
  const found = withoutCell(state, command.cellId);
  if (!found) return { ok: false, state, error: 'unknownCell' };
  switch (command.type) {
    case 'promote': {
      const { cell, chamber } = found;
      // The replaced parent leaves the colony; the Archive keeps blueprints from a later milestone on.
      return {
        ok: true,
        state: {
          ...state,
          breeding: {
            ...state.breeding,
            chamber,
            pair: { ...state.breeding.pair, [cell.lineage]: cell },
          },
          stats: { ...state.stats, promoted: state.stats.promoted + 1 },
        },
      };
    }
    case 'recycle':
      return {
        ok: true,
        state: {
          ...state,
          breeding: { ...state.breeding, chamber: found.chamber },
          resources: {
            ...state.resources,
            aminoAcids: state.resources.aminoAcids + data.breeding.recycleAminoAcids,
          },
          stats: { ...state.stats, recycled: state.stats.recycled + 1 },
        },
      };
  }
}
