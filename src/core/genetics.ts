// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Genome model, inheritance and mutation (GDD: "Inheritance and mutation").
 * Pure functions: randomness only comes from the Rng that is passed in.
 */

import type {
  FounderGenome,
  GameData,
  NumericTrait,
  ProfileTrait,
  StepMutation,
  Trait,
} from './data';
import type { Rng } from './rng';

export type Allele = number | string;

/** What happened to an allele at birth; kept for display and for later milestones. */
export type MutationId = 'drift' | 'leap' | 'shift' | 'flip' | 'cost';

export interface Gene {
  readonly alleles: readonly [Allele, Allele];
  readonly mutations: readonly MutationId[];
}

export type Genome = Readonly<Record<string, Gene>>;

/** Expressed trait values: numbers for numeric traits, profile names for profile traits. */
export type Traits = Readonly<Record<string, Allele>>;

export function genomeFromFounder(founder: FounderGenome): Genome {
  const genome: Record<string, Gene> = {};
  for (const [id, alleles] of Object.entries(founder)) {
    genome[id] = { alleles: [alleles[0], alleles[1]], mutations: [] };
  }
  return genome;
}

function gene(genome: Genome, id: string): Gene {
  const g = genome[id];
  if (!g) throw new Error(`Genome has no gene ${id}`);
  return g;
}

/** Expresses one numeric gene by its trait's rule. */
export function expressNumeric(trait: NumericTrait, a: number, b: number): number {
  switch (trait.expression) {
    case 'mean':
      return (a + b) / 2;
    case 'additive':
      return a + b;
    case 'weakest':
      return Math.min(a, b);
  }
}

/**
 * Resolves a profile gene. A specialist allele beats the recessive one; two
 * different specialists need a tie-break, which the caller decides once at
 * birth (`chooseSecond`) so the expressed profile stays fixed for life.
 */
export function expressProfile(
  trait: ProfileTrait,
  a: string,
  b: string,
  chooseSecond: boolean,
): string {
  if (a === b) return a;
  if (a === trait.recessive) return b;
  if (b === trait.recessive) return a;
  return chooseSecond ? b : a;
}

/**
 * Expressed traits of a cell. `fixed` holds profile values decided at birth;
 * when absent (founders), ties resolve to the first allele.
 */
export function express(
  genome: Genome,
  data: GameData,
  fixed: Readonly<Record<string, string>> = {},
): Traits {
  const traits: Record<string, Allele> = {};
  for (const t of data.traits) {
    const [a, b] = gene(genome, t.id).alleles;
    if (t.kind === 'numeric') {
      traits[t.id] = expressNumeric(t, a as number, b as number);
    } else {
      traits[t.id] = fixed[t.id] ?? expressProfile(t, a as string, b as string, false);
    }
  }
  return traits;
}

function clamp(trait: NumericTrait, value: number): number {
  const low = Math.max(trait.min, value);
  return trait.max === undefined ? low : Math.min(trait.max, low);
}

interface MutatedAllele {
  readonly value: Allele;
  readonly mutation: MutationId | null;
}

function step(n: number, m: StepMutation, rng: Rng): number {
  return m.factor ? n * (1 + rng.uniform(...m.factor)) : n + rng.uniform(...m.add!);
}

/** A primed parent: its allele of `trait` flips to `value` with `chance` instead of the usual flip. */
export interface Priming {
  readonly trait: string;
  readonly value: string;
  readonly chance: number;
}

function mutateAllele(trait: Trait, value: Allele, rng: Rng, priming?: Priming): MutatedAllele {
  if (trait.kind === 'profile') {
    if (priming && priming.trait === trait.id) {
      if (rng.chance(priming.chance)) return { value: priming.value, mutation: 'flip' };
      return { value, mutation: null };
    }
    const flip = trait.mutation.flip;
    if (flip && rng.chance(flip.chance)) return { value: rng.pick(trait.values), mutation: 'flip' };
    return { value, mutation: null };
  }
  const n = value as number;
  const { drift, leap, shift } = trait.mutation;
  // One roll decides between leap, drift and nothing, so the chances never overlap.
  if (drift || leap) {
    const roll = rng.float();
    const leapChance = leap?.chance ?? 0;
    if (leap && roll < leapChance) {
      return { value: clamp(trait, step(n, leap, rng)), mutation: 'leap' };
    }
    if (drift && roll < leapChance + drift.chance) {
      return { value: clamp(trait, step(n, drift, rng)), mutation: 'drift' };
    }
  }
  if (shift && rng.chance(shift.chance)) {
    return { value: clamp(trait, n + rng.uniform(...shift.add)), mutation: 'shift' };
  }
  return { value: n, mutation: null };
}

export interface Offspring {
  readonly genome: Genome;
  /** Profile values decided at birth (two different specialist alleles). */
  readonly fixed: Readonly<Record<string, string>>;
  /** Number of mutations that cost tolerance. */
  readonly mutationCount: number;
}

/**
 * Creates a child genome: one random allele per gene from each parent,
 * then mutation, then the tolerance cost of every costly mutation.
 * The random calls happen in a fixed order, so the result depends only on
 * the parents, the data and the generator state.
 */
export function inherit(
  mother: Genome,
  father: Genome,
  data: GameData,
  rng: Rng,
  /** Priming of the father (Thal), if any. */
  priming?: Priming,
): Offspring {
  const genome: Record<string, { alleles: [Allele, Allele]; mutations: MutationId[] }> = {};
  let costly = 0;
  for (const t of data.traits) {
    const fromMother = gene(mother, t.id).alleles[rng.int(2)]!;
    const fromFather = gene(father, t.id).alleles[rng.int(2)]!;
    const first = mutateAllele(t, fromMother, rng);
    const second = mutateAllele(t, fromFather, rng, priming);
    const mutations: MutationId[] = [];
    for (const m of [first.mutation, second.mutation]) {
      if (m === null) continue;
      mutations.push(m);
      if (t.mutationCost !== false) costly += 1;
    }
    genome[t.id] = { alleles: [first.value, second.value], mutations };
  }

  const cost = data.breeding.toleranceCost;
  const tolTrait = data.traits.find((t) => t.id === cost.trait) as NumericTrait;
  const tol = genome[cost.trait]!;
  for (let i = 0; i < costly; i++) {
    const index = rng.int(2);
    tol.alleles[index] = clamp(
      tolTrait,
      (tol.alleles[index] as number) - rng.uniform(...cost.amount),
    );
    tol.mutations.push('cost');
  }

  const fixed: Record<string, string> = {};
  for (const t of data.traits) {
    if (t.kind !== 'profile') continue;
    const [a, b] = genome[t.id]!.alleles as [string, string];
    if (a !== b && a !== t.recessive && b !== t.recessive) {
      fixed[t.id] = expressProfile(t, a, b, rng.chance(0.5));
    }
  }
  return { genome, fixed, mutationCount: costly };
}
