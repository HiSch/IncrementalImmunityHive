// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Game data: typed views of data/*.json and their validation.
 * The JSON schemas in data/schema/ describe the same rules for editors;
 * this module enforces them at startup and in the unit tests.
 */

export type Range = readonly [number, number];

export interface FactorMutation {
  readonly chance: number;
  readonly factor: Range;
}

export interface NumericTrait {
  readonly id: string;
  readonly kind: 'numeric';
  readonly expression: 'mean' | 'additive' | 'weakest';
  readonly visible: boolean;
  readonly min: number;
  readonly max?: number;
  readonly unit: string;
  readonly mutationCost?: boolean;
  readonly mutation: {
    readonly drift?: FactorMutation;
    readonly leap?: FactorMutation;
    readonly shift?: { readonly chance: number; readonly add: Range };
  };
}

export interface ProfileTrait {
  readonly id: string;
  readonly kind: 'profile';
  readonly expression: 'dominance';
  readonly visible: boolean;
  readonly values: readonly string[];
  readonly recessive: string;
  readonly mutationCost?: boolean;
  readonly mutation: { readonly flip?: { readonly chance: number } };
}

export type Trait = NumericTrait | ProfileTrait;

export type FounderGenome = Readonly<Record<string, readonly [number | string, number | string]>>;

export interface BreedingData {
  readonly tickRate: number;
  readonly interval: {
    readonly trait: string;
    readonly baseSeconds: number;
    readonly proReference: number;
    readonly minSeconds: number;
  };
  readonly chamberPlaces: number;
  readonly recycleAminoAcids: number;
  readonly toleranceCost: { readonly trait: string; readonly amount: Range };
  readonly save: { readonly autosaveSeconds: number; readonly catchUpCapSeconds: number };
  readonly founders: { readonly B: FounderGenome; readonly T: FounderGenome };
}

export interface GameData {
  readonly traits: readonly Trait[];
  readonly breeding: BreedingData;
}

export class DataError extends Error {}

type Json = unknown;

function fail(path: string, message: string): never {
  throw new DataError(`${path}: ${message}`);
}

function obj(value: Json, path: string): Record<string, Json> {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    fail(path, 'object expected');
  return value as Record<string, Json>;
}

function num(value: Json, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(path, 'number expected');
  return value;
}

function chance(value: Json, path: string): number {
  const n = num(value, path);
  if (n < 0 || n > 1) fail(path, 'chance must be between 0 and 1');
  return n;
}

function range(value: Json, path: string): Range {
  if (!Array.isArray(value) || value.length !== 2) fail(path, 'pair of numbers expected');
  const a = num(value[0], `${path}[0]`);
  const b = num(value[1], `${path}[1]`);
  if (a > b) fail(path, 'lower bound above upper bound');
  return [a, b];
}

function onlyKeys(o: Record<string, Json>, allowed: readonly string[], path: string): void {
  for (const key of Object.keys(o)) {
    if (!allowed.includes(key)) fail(`${path}.${key}`, 'unknown property');
  }
}

function factorMutation(value: Json, path: string): FactorMutation {
  const o = obj(value, path);
  onlyKeys(o, ['chance', 'factor'], path);
  return { chance: chance(o.chance, `${path}.chance`), factor: range(o.factor, `${path}.factor`) };
}

function trait(value: Json, path: string): Trait {
  const o = obj(value, path);
  if (typeof o.id !== 'string' || !/^[A-Z]{3}$/.test(o.id))
    fail(`${path}.id`, 'three capital letters expected');
  if (typeof o.visible !== 'boolean') fail(`${path}.visible`, 'boolean expected');
  if (o.mutationCost !== undefined && typeof o.mutationCost !== 'boolean') {
    fail(`${path}.mutationCost`, 'boolean expected');
  }
  const mutation = obj(o.mutation, `${path}.mutation`);
  if (o.kind === 'numeric') {
    onlyKeys(
      o,
      ['id', 'kind', 'expression', 'visible', 'min', 'max', 'unit', 'mutationCost', 'mutation'],
      path,
    );
    if (o.expression !== 'mean' && o.expression !== 'additive' && o.expression !== 'weakest') {
      fail(`${path}.expression`, 'mean, additive or weakest expected');
    }
    if (typeof o.unit !== 'string') fail(`${path}.unit`, 'string expected');
    onlyKeys(mutation, ['drift', 'leap', 'shift'], `${path}.mutation`);
    const shift =
      mutation.shift === undefined ? undefined : obj(mutation.shift, `${path}.mutation.shift`);
    if (shift) onlyKeys(shift, ['chance', 'add'], `${path}.mutation.shift`);
    const result: NumericTrait = {
      id: o.id,
      kind: 'numeric',
      expression: o.expression,
      visible: o.visible,
      min: num(o.min, `${path}.min`),
      ...(o.max === undefined ? {} : { max: num(o.max, `${path}.max`) }),
      unit: o.unit,
      ...(o.mutationCost === undefined ? {} : { mutationCost: o.mutationCost }),
      mutation: {
        ...(mutation.drift === undefined
          ? {}
          : { drift: factorMutation(mutation.drift, `${path}.mutation.drift`) }),
        ...(mutation.leap === undefined
          ? {}
          : { leap: factorMutation(mutation.leap, `${path}.mutation.leap`) }),
        ...(shift === undefined
          ? {}
          : {
              shift: {
                chance: chance(shift.chance, `${path}.mutation.shift.chance`),
                add: range(shift.add, `${path}.mutation.shift.add`),
              },
            }),
      },
    };
    if (result.max !== undefined && result.max < result.min) fail(`${path}.max`, 'below min');
    return result;
  }
  if (o.kind === 'profile') {
    onlyKeys(
      o,
      ['id', 'kind', 'expression', 'visible', 'values', 'recessive', 'mutationCost', 'mutation'],
      path,
    );
    if (o.expression !== 'dominance') fail(`${path}.expression`, 'dominance expected');
    if (
      !Array.isArray(o.values) ||
      o.values.length < 2 ||
      !o.values.every((v) => typeof v === 'string')
    ) {
      fail(`${path}.values`, 'at least two strings expected');
    }
    const values = o.values as string[];
    if (typeof o.recessive !== 'string' || !values.includes(o.recessive)) {
      fail(`${path}.recessive`, 'must be one of values');
    }
    onlyKeys(mutation, ['flip'], `${path}.mutation`);
    const flip =
      mutation.flip === undefined ? undefined : obj(mutation.flip, `${path}.mutation.flip`);
    if (flip) onlyKeys(flip, ['chance'], `${path}.mutation.flip`);
    return {
      id: o.id,
      kind: 'profile',
      expression: 'dominance',
      visible: o.visible,
      values,
      recessive: o.recessive,
      ...(o.mutationCost === undefined ? {} : { mutationCost: o.mutationCost }),
      mutation: flip
        ? { flip: { chance: chance(flip.chance, `${path}.mutation.flip.chance`) } }
        : {},
    };
  }
  return fail(`${path}.kind`, 'numeric or profile expected');
}

export function parseTraits(value: Json): readonly Trait[] {
  const root = obj(value, 'traits.json');
  onlyKeys(root, ['$schema', 'traits'], 'traits.json');
  if (!Array.isArray(root.traits) || root.traits.length === 0)
    fail('traits.json.traits', 'non-empty list expected');
  const traits = root.traits.map((t, i) => trait(t, `traits.json.traits[${i}]`));
  const ids = new Set<string>();
  for (const t of traits) {
    if (ids.has(t.id)) fail('traits.json', `duplicate trait ${t.id}`);
    ids.add(t.id);
  }
  return traits;
}

function founderGenome(value: Json, path: string, traits: readonly Trait[]): FounderGenome {
  const o = obj(value, path);
  const genome: Record<string, readonly [number | string, number | string]> = {};
  for (const t of traits) {
    const alleles = o[t.id];
    if (!Array.isArray(alleles) || alleles.length !== 2)
      fail(`${path}.${t.id}`, 'two alleles expected');
    if (t.kind === 'numeric') {
      genome[t.id] = [num(alleles[0], `${path}.${t.id}[0]`), num(alleles[1], `${path}.${t.id}[1]`)];
    } else {
      for (const a of alleles) {
        if (typeof a !== 'string' || !t.values.includes(a))
          fail(`${path}.${t.id}`, `unknown profile ${String(a)}`);
      }
      genome[t.id] = [alleles[0] as string, alleles[1] as string];
    }
  }
  onlyKeys(
    o,
    traits.map((t) => t.id),
    path,
  );
  return genome;
}

export function parseBreeding(value: Json, traits: readonly Trait[]): BreedingData {
  const p = 'breeding.json';
  const o = obj(value, p);
  onlyKeys(
    o,
    [
      '$schema',
      'tickRate',
      'interval',
      'chamberPlaces',
      'recycleAminoAcids',
      'toleranceCost',
      'save',
      'founders',
    ],
    p,
  );
  const positive = (v: Json, path: string) => {
    const n = num(v, path);
    if (n <= 0) fail(path, 'must be above 0');
    return n;
  };
  const integer = (v: Json, path: string) => {
    const n = positive(v, path);
    if (!Number.isInteger(n)) fail(path, 'whole number expected');
    return n;
  };
  const interval = obj(o.interval, `${p}.interval`);
  onlyKeys(interval, ['trait', 'baseSeconds', 'proReference', 'minSeconds'], `${p}.interval`);
  const speedTrait = traits.find((t) => t.id === interval.trait);
  if (!speedTrait || speedTrait.kind !== 'numeric')
    fail(`${p}.interval.trait`, 'numeric trait id expected');
  const cost = obj(o.toleranceCost, `${p}.toleranceCost`);
  onlyKeys(cost, ['trait', 'amount'], `${p}.toleranceCost`);
  const costTrait = traits.find((t) => t.id === cost.trait);
  if (!costTrait || costTrait.kind !== 'numeric')
    fail(`${p}.toleranceCost.trait`, 'numeric trait id expected');
  const save = obj(o.save, `${p}.save`);
  onlyKeys(save, ['autosaveSeconds', 'catchUpCapSeconds'], `${p}.save`);
  const catchUp = num(save.catchUpCapSeconds, `${p}.save.catchUpCapSeconds`);
  if (catchUp < 0) fail(`${p}.save.catchUpCapSeconds`, 'must not be negative');
  const founders = obj(o.founders, `${p}.founders`);
  onlyKeys(founders, ['B', 'T'], `${p}.founders`);
  const recycle = num(o.recycleAminoAcids, `${p}.recycleAminoAcids`);
  if (recycle < 0) fail(`${p}.recycleAminoAcids`, 'must not be negative');
  return {
    tickRate: integer(o.tickRate, `${p}.tickRate`),
    interval: {
      trait: interval.trait as string,
      baseSeconds: positive(interval.baseSeconds, `${p}.interval.baseSeconds`),
      proReference: positive(interval.proReference, `${p}.interval.proReference`),
      minSeconds: positive(interval.minSeconds, `${p}.interval.minSeconds`),
    },
    chamberPlaces: integer(o.chamberPlaces, `${p}.chamberPlaces`),
    recycleAminoAcids: recycle,
    toleranceCost: {
      trait: cost.trait as string,
      amount: range(cost.amount, `${p}.toleranceCost.amount`),
    },
    save: {
      autosaveSeconds: positive(save.autosaveSeconds, `${p}.save.autosaveSeconds`),
      catchUpCapSeconds: catchUp,
    },
    founders: {
      B: founderGenome(founders.B, `${p}.founders.B`, traits),
      T: founderGenome(founders.T, `${p}.founders.T`, traits),
    },
  };
}

export function parseGameData(traitsJson: Json, breedingJson: Json): GameData {
  const traits = parseTraits(traitsJson);
  return { traits, breeding: parseBreeding(breedingJson, traits) };
}
