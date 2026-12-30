// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The game state: one serialisable object of plain data (no class instances),
 * saved as a whole. Derived values such as expressed traits are not stored.
 */

import type { BattleInput, Outcome, Rewards } from './battle';
import { STAT_IDS, type GameData, type ResourceId, type StatId } from './data';
import { genomeFromFounder, type Genome } from './genetics';
import { seedState, type RngState } from './rng';

/** Save format version. Raise it and add a migration in src/persistence/migrate.ts. */
export const STATE_VERSION = 4;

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
  /** Thal primed with antigen samples: the next offspring lean towards `family`. */
  readonly priming: { readonly family: string; readonly left: number } | null;
}

export type Role = 'producer' | 'supplier' | 'defender';
export const ROLES: readonly Role[] = ['producer', 'supplier', 'defender'];

/** A cell working in the colony. Only assigned cells age. */
export interface Member {
  readonly cell: Antibody;
  readonly role: Role;
  readonly assignedTick: number;
  /** Tick at which the cell retires (end of its lifespan). */
  readonly retiresTick: number;
  /** Supplier: ticks of work towards the next conversion; unused by other roles. */
  readonly work: number;
  /** Defender: its isotype (data/battle.json); null for other roles. */
  readonly isotype: string | null;
  /** Battles won as a defender. */
  readonly wins: number;
  /** Pathogen families it has beaten. */
  readonly fought: readonly string[];
}

/** A retired veteran defender: a small permanent damage bonus against the families it fought. */
export interface MemoryCell {
  readonly id: string;
  readonly families: readonly string[];
  readonly retiredTick: number;
}

export interface ColonyState {
  readonly members: readonly Member[];
  /** Upgrade level per building id (data/colony.json). */
  readonly buildings: Readonly<Record<string, number>>;
  readonly memory: readonly MemoryCell[];
}

/** Battle progress of one region; regions without an entry have none. */
export interface RegionProgress {
  /** Highest wave cleared. */
  readonly cleared: number;
  /** Resistance the strain has built up per target profile (bacteria). */
  readonly resistance: Readonly<Record<string, number>>;
  /** Tick of the last antigenic drift (viruses); defenders born before it deal less damage. */
  readonly driftTick: number;
}

/** The last battle: its input replays the full log, so the log itself is not stored. */
export interface LastBattle {
  readonly input: BattleInput;
  readonly tick: number;
  readonly outcome: Outcome;
  readonly rewards: Rewards | null;
  readonly firstClear: boolean;
  readonly friendlyHits: number;
  readonly exhausted: number;
}

export interface BattleState {
  readonly regions: Readonly<Record<string, RegionProgress>>;
  /** The squad can fight again from this tick on. */
  readonly readyTick: number;
  readonly last: LastBattle | null;
  /** The cleared wave auto-battle repeats; null while it is off. */
  readonly auto: { readonly region: string; readonly wave: number } | null;
  /** Auto-battle ended by itself after a lost battle or a collapse. */
  readonly autoStopped: boolean;
}

/** A scene that has happened, in order. */
export interface StoryEntry {
  readonly id: string;
  readonly tick: number;
}

export interface StoryState {
  /** Hidden harmony of the colony, 0–100; the player only ever sees its symptoms. */
  readonly harmony: number;
  /** Events that fired, flags they set and tutorial goals reached (`goal.<id>`). */
  readonly flags: Readonly<Record<string, true>>;
  /** Oldest first. */
  readonly log: readonly StoryEntry[];
  /** How many log entries the player has read. */
  readonly read: number;
  /** After a collapse Mara rests until this tick. */
  readonly restUntil: number;
}

/** A replaced parent kept in Mnemos's Archive; pinned blueprints are never pushed out. */
export interface Blueprint {
  readonly cell: Antibody;
  readonly pinned: boolean;
  readonly archivedTick: number;
}

export interface ArchiveState {
  /** Newest first. */
  readonly blueprints: readonly Blueprint[];
}

export type Stats = Readonly<Record<StatId, number>>;

export type Resources = Readonly<Record<ResourceId, number>>;

export interface GameState {
  readonly version: number;
  readonly tick: number;
  /** Wall-clock time (ms since epoch) of the last save; set by the app, never read by the core. */
  readonly lastSeen: number;
  readonly seed: number;
  readonly rngState: RngState;
  readonly resources: Resources;
  /** Antigen samples per pathogen family. */
  readonly antigens: Readonly<Record<string, number>>;
  /** Soma Integrity: Mara's health, 0–100. */
  readonly soma: number;
  readonly breeding: BreedingState;
  readonly colony: ColonyState;
  readonly archive: ArchiveState;
  readonly battle: BattleState;
  readonly story: StoryState;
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
    resources: { aminoAcids: 0, cytokines: 0 },
    antigens: Object.fromEntries(data.pathogens.families.map((f) => [f.id, 0])),
    soma: data.battle.soma.start,
    breeding: {
      pair: {
        B: founder('B', 1, genomeFromFounder(data.breeding.founders.B)),
        T: founder('T', 2, genomeFromFounder(data.breeding.founders.T)),
      },
      progress: 0,
      chamber: [],
      nextSerial: 3,
      priming: null,
    },
    colony: {
      members: [],
      buildings: Object.fromEntries(data.colony.buildings.map((b) => [b.id, 0])),
      memory: [],
    },
    archive: { blueprints: [] },
    battle: { regions: {}, readyTick: 0, last: null, auto: null, autoStopped: false },
    story: { harmony: data.tolerance.harmony.start, flags: {}, log: [], read: 0, restUntil: 0 },
    stats: Object.fromEntries(STAT_IDS.map((id) => [id, 0])) as Record<StatId, number>,
  };
}
