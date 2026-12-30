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
  /**
   * v0.3 → v0.4: battles. Every cell gets the three combat genes (the breeding
   * pair the founders' alleles, everybody else none), defenders the IgG isotype,
   * and the game antigen samples, Soma Integrity and battle progress.
   */
  2: (save) => {
    const special = (alleles: [number, number]) => ({ alleles, mutations: [] });
    const withGenes = (cell: unknown, alleles: [number, number]) => {
      if (!isRecord(cell) || !isRecord(cell.genome)) return cell;
      return {
        ...cell,
        genome: {
          ...cell.genome,
          NEU: special(alleles),
          TAG: special(alleles),
          CMP: special(alleles),
        },
      };
    };
    const none = (cell: unknown) => withGenes(cell, [0, 0]);
    const breeding = isRecord(save.breeding) ? save.breeding : {};
    const pair = isRecord(breeding.pair) ? breeding.pair : {};
    const colony = isRecord(save.colony) ? save.colony : {};
    const archive = isRecord(save.archive) ? save.archive : {};
    const stats = isRecord(save.stats) ? save.stats : {};
    const list = (value: unknown) => (Array.isArray(value) ? value : []);
    return {
      ...save,
      antigens: { viral: 0, bacterial: 0, parasitic: 0 },
      soma: 100,
      breeding: {
        ...breeding,
        pair: { B: withGenes(pair.B, [1, 0]), T: withGenes(pair.T, [0, 1]) },
        chamber: list(breeding.chamber).map(none),
        priming: null,
      },
      colony: {
        ...colony,
        members: list(colony.members).map((m: unknown) =>
          isRecord(m)
            ? {
                ...m,
                cell: none(m.cell),
                isotype: m.role === 'defender' ? 'IgG' : null,
                wins: 0,
                fought: [],
              }
            : m,
        ),
        memory: [],
      },
      archive: {
        ...archive,
        blueprints: list(archive.blueprints).map((b: unknown) =>
          isRecord(b) ? { ...b, cell: none(b.cell) } : b,
        ),
      },
      battle: { regions: {}, readyTick: 0, last: null },
      stats: { ...stats, battles: 0, victories: 0, friendlyFire: 0 },
    };
  },
  /**
   * v0.4 → v0.5: story, harmony, auto-battle, the Screening Station and four
   * counters. The story starts from the beginning: scenes and goals the player
   * is already past are filled in by the story system on the first tick.
   */
  3: (save) => {
    const colony = isRecord(save.colony) ? save.colony : {};
    const buildings = isRecord(colony.buildings) ? colony.buildings : {};
    const battle = isRecord(save.battle) ? save.battle : {};
    const stats = isRecord(save.stats) ? save.stats : {};
    const count = (value: unknown) => (typeof value === 'number' ? value : 0);
    return {
      ...save,
      colony: { ...colony, buildings: { ...buildings, screeningStation: 0 } },
      battle: { ...battle, auto: null, autoStopped: false },
      story: { harmony: 80, flags: {}, log: [], read: 0, restUntil: 0 },
      stats: {
        ...stats,
        defeats: Math.max(0, count(stats.battles) - count(stats.victories)),
        primed: 0,
        defected: 0,
        collapses: 0,
      },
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
    Array.isArray(save.archive.blueprints) &&
    isRecord(save.antigens) &&
    typeof save.soma === 'number' &&
    isRecord(save.battle) &&
    isRecord(save.battle.regions) &&
    isRecord(save.story) &&
    typeof save.story.harmony === 'number' &&
    isRecord(save.story.flags) &&
    Array.isArray(save.story.log);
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
