// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The game state: one serialisable object of plain data (no class instances),
 * saved as a whole. Derived values such as expressed traits are not stored.
 */

import type { GameData } from './data';
import { genomeFromFounder, type Genome } from './genetics';
import { seedState, type RngState } from './rng';

/** Save format version. Raise it and add a migration in src/persistence/migrate.ts. */
export const STATE_VERSION = 1;

export type Lineage = 'B' | 'T';
export const LINEAGES: readonly Lineage[] = ['B', 'T'];

export interface Antibody {
  /** Display id such as `B-0142`. */
  readonly id: string;
  readonly lineage: Lineage;
  readonly generation: number;
  /** Ids of the breeding pair that produced the cell; null for founders. */
  readonly parents: readonly [string, string] | null;
  readonly genome: Genome;
  /** Profile values decided at birth (see genetics.inherit). */
  readonly fixed: Readonly<Record<string, string>>;
  readonly mutationCount: number;
  readonly bornTick: number;
}

export interface BreedingState {
  /** Vela's place holds a B cell, Thal's place a T cell. */
  readonly pair: Readonly<Record<Lineage, Antibody>>;
  /** Ticks since the last offspring. */
  readonly progress: number;
  /** The Selection Chamber: offspring waiting for the player's choice. */
  readonly chamber: readonly Antibody[];
  readonly nextSerial: number;
}

export interface Stats {
  readonly born: number;
  readonly promoted: number;
  readonly recycled: number;
}

export interface GameState {
  readonly version: number;
  readonly tick: number;
  /** Wall-clock time (ms since epoch) of the last save; set by the app, never read by the core. */
  readonly lastSeen: number;
  readonly seed: number;
  readonly rngState: RngState;
  readonly resources: { readonly aminoAcids: number };
  readonly breeding: BreedingState;
  readonly stats: Stats;
}

export function cellId(lineage: Lineage, serial: number): string {
  return `${lineage}-${String(serial).padStart(4, '0')}`;
}

function founder(lineage: Lineage, serial: number, genome: Genome): Antibody {
  return {
    id: cellId(lineage, serial),
    lineage,
    generation: 0,
    parents: null,
    genome,
    fixed: {},
    mutationCount: 0,
    bornTick: 0,
  };
}

export function createGame(seed: number, data: GameData, now = 0): GameState {
  return {
    version: STATE_VERSION,
    tick: 0,
    lastSeen: now,
    seed: seed >>> 0,
    rngState: seedState(seed),
    resources: { aminoAcids: 0 },
    breeding: {
      pair: {
        B: founder('B', 1, genomeFromFounder(data.breeding.founders.B)),
        T: founder('T', 2, genomeFromFounder(data.breeding.founders.T)),
      },
      progress: 0,
      chamber: [],
      nextSerial: 3,
    },
    stats: { born: 0, promoted: 0, recycled: 0 },
  };
}
