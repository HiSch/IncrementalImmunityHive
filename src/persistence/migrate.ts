// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Save-game migrations. Each entry turns a save of version n into version n + 1;
 * on load they run one after another until the save reaches STATE_VERSION.
 * Every migration needs a stored sample save and a test (tests/unit/migrate.test.ts).
 */

import { STATE_VERSION, type GameState } from '../core/state';

type Migration = (save: Record<string, unknown>) => Record<string, unknown>;

/**
 * MIGRATIONS[n] upgrades a version-n save. Migrations are frozen history: they
 * spell out the values of their time instead of reading the current data files.
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  /** v0.2 → v0.3: cytokines, the colony with its chambers, the Archive and two counters. */
  1: (save) => {
    const resources = isRecord(save.resources) ? save.resources : {};
    const stats = isRecord(save.stats) ? save.stats : {};
    return {
      ...save,
      resources: { ...resources, cytokines: 0 },
      colony: {
        members: [],
        buildings: { selectionChamber: 0, nutrientDucts: 0, signalLab: 0, follicleBarracks: 0 },
      },
      archive: { blueprints: [] },
      stats: { ...stats, assigned: 0, retired: 0 },
    };
  },
};

export type SaveErrorCode = 'notASave' | 'damaged' | 'checksum' | 'newerVersion';

/** A save that cannot be used; `code` selects the player-facing message (`save.error.<code>`). */
export class SaveError extends Error {
  constructor(
    readonly code: SaveErrorCode,
    detail?: string,
  ) {
    super(detail ?? code);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Minimal shape check so a damaged save is rejected instead of crashing the game later. */
function assertState(
  save: Record<string, unknown>,
): asserts save is Record<string, unknown> & GameState {
  const breeding = save.breeding;
  const ok =
    typeof save.tick === 'number' &&
    typeof save.seed === 'number' &&
    Array.isArray(save.rngState) &&
    save.rngState.length === 4 &&
    isRecord(save.resources) &&
    isRecord(save.stats) &&
    isRecord(breeding) &&
    isRecord(breeding.pair) &&
    isRecord(breeding.pair.B) &&
    isRecord(breeding.pair.T) &&
    Array.isArray(breeding.chamber) &&
    isRecord(save.colony) &&
    Array.isArray(save.colony.members) &&
    isRecord(save.colony.buildings) &&
    isRecord(save.archive) &&
    Array.isArray(save.archive.blueprints);
  if (!ok) throw new SaveError('damaged');
}

export function migrate(raw: unknown): GameState {
  if (!isRecord(raw) || typeof raw.version !== 'number') throw new SaveError('notASave');
  let save = raw;
  if ((save.version as number) > STATE_VERSION) {
    throw new SaveError('newerVersion');
  }
  while ((save.version as number) < STATE_VERSION) {
    const from = save.version as number;
    const step = MIGRATIONS[from];
    if (!step) throw new SaveError('damaged', `No migration from save version ${from}`);
    save = { ...step(save), version: from + 1 };
  }
  assertState(save);
  return save;
}
