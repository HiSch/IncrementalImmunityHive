// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Game data: typed views of data/*.json and their validation.
 * The JSON schemas in data/schema/ describe the same rules for editors;
 * this module enforces them at startup and in the unit tests.
 */

export type Range = readonly [number, number];

/**
 * Drift or leap of a numeric allele: either relative (`factor`: value × (1 + U))
 * or absolute (`add`: value + U). Exactly one of the two is set.
 */
export type StepMutation =
  | { readonly chance: number; readonly factor: Range; readonly add?: undefined }
  | { readonly chance: number; readonly add: Range; readonly factor?: undefined };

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
    readonly drift?: StepMutation;
    readonly leap?: StepMutation;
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
    /** Curve of the speed-up: 1 is linear in the trait, lower values flatten it. */
    readonly exponent: number;
    readonly minSeconds: number;
  };
  readonly recycleAminoAcids: number;
  readonly toleranceCost: { readonly trait: string; readonly amount: Range };
  readonly save: {
    readonly autosaveSeconds: number;
    /** Time away that is simulated tick by tick. */
    readonly exactSeconds: number;
    /** Longest time away that counts. */
    readonly offlineCapSeconds: number;
    /** Step size of the projection beyond `exactSeconds`. */
    readonly projectionStepSeconds: number;
  };
  readonly founders: { readonly B: FounderGenome; readonly T: FounderGenome };
}

export const RESOURCES = ['aminoAcids', 'cytokines'] as const;
export type ResourceId = (typeof RESOURCES)[number];
export type Amounts = Readonly<Partial<Record<ResourceId, number>>>;

/** Slot kinds that buildings extend: the Selection Chamber, the three colony roles and tolerance screening. */
export const SLOT_KINDS = ['chamber', 'producer', 'supplier', 'defender', 'screening'] as const;
export type SlotKind = (typeof SLOT_KINDS)[number];

export interface BuildingData {
  readonly id: string;
  readonly slot: SlotKind;
  /** Slots before the first upgrade. */
  readonly start: number;
  /** Most slots the building can reach; none when absent. */
  readonly max?: number;
  /** Cost of the first upgrade; the next level costs cost × factor^level. */
  readonly cost: Amounts;
  readonly factor: number;
  /** Upgrades can only be bought once this battle progress is reached. */
  readonly unlock?: Unlock;
}

export interface ColonyData {
  readonly producer: {
    readonly trait: string;
    readonly resource: ResourceId;
    readonly baseRate: number;
    readonly reference: number;
    /** Curve of the trait bonus: 1 is linear, lower values flatten it. */
    readonly exponent: number;
  };
  readonly supplier: {
    readonly trait: string;
    readonly input: { readonly resource: ResourceId; readonly amount: number };
    readonly output: { readonly resource: ResourceId; readonly amount: number };
    readonly baseSeconds: number;
    readonly reference: number;
  };
  readonly lifespan: { readonly trait: string; readonly secondsPerUnit: number };
  readonly releaseAminoAcids: number;
  readonly archiveSlots: number;
  readonly buildings: readonly BuildingData[];
}

/** A condition on battle progress: `wave` of `region` has been cleared. */
export interface Unlock {
  readonly region: string;
  readonly wave: number;
}

export interface IsotypeData {
  readonly id: string;
  readonly damage: number;
  readonly hp: number;
  readonly attackSeconds: number;
  /** Enemies hit per attack. */
  readonly targets: number;
  /** Cost of switching a defender to this isotype. */
  readonly cost: Amounts;
  readonly unlock?: Unlock;
  /** Damage factor in mucosal regions. */
  readonly mucosalBonus?: number;
  /** Share of the enemy armour that still counts. */
  readonly armourFactor?: number;
  /** Added to the tolerance for the friendly-fire check. */
  readonly toleranceOffset?: number;
}

export interface BattleData {
  readonly timeLimitSeconds: number;
  /** Pause after a battle before the squad can fight again. */
  readonly recoverySeconds: number;
  readonly hpPerStability: number;
  /** Which genes the battle reads. */
  readonly traits: {
    readonly affinity: string;
    readonly stability: string;
    readonly profile: string;
    readonly tolerance: string;
    readonly neutralization: string;
    readonly tagging: string;
    readonly complement: string;
  };
  readonly profileFactor: {
    readonly match: number;
    readonly neutral: number;
    readonly other: number;
  };
  readonly isotypes: readonly IsotypeData[];
  readonly specials: {
    readonly neutralization: { readonly reference: number; readonly bossDamage: number };
    readonly tagging: {
      readonly reference: number;
      readonly seconds: number;
      readonly bonus: number;
    };
    readonly complement: { readonly reference: number; readonly share: number };
  };
  readonly friendlyFire: {
    readonly threshold: number;
    readonly divisor: number;
    readonly somaLoss: number;
  };
  readonly exhaustionLifespanLoss: number;
  readonly soma: {
    readonly start: number;
    readonly max: number;
    readonly regenPerMinute: number;
    readonly lossPerDefeat: number;
  };
  readonly rewards: {
    readonly aminoAcids: number;
    readonly factor: number;
    readonly antigens: number;
    readonly guardianAntigens: number;
    readonly bossAntigens: number;
  };
  readonly memory: {
    readonly winsNeeded: number;
    readonly max: number;
    readonly damageBonus: number;
  };
  readonly priming: {
    readonly cost: number;
    readonly offspring: number;
    readonly flipChance: number;
    readonly unlock?: Unlock;
  };
  readonly autoBattle: {
    /** Auto-battle waits while Soma Integrity is below this value. */
    readonly minSoma: number;
    /** Offline projection: one simulated battle stands for this many seconds of battles. */
    readonly projectionSeconds: number;
    readonly unlock?: Unlock;
  };
}

export interface EnemyData {
  readonly id: string;
  readonly hp: number;
  readonly damage: number;
  readonly attackSeconds: number;
  readonly armour?: number;
  /** Extra armour per wave after the first. */
  readonly armourPerWave?: number;
  /** Resistance against every profile (bosses). */
  readonly resistance?: number;
  /** Resistance lost for each different target profile in the squad. */
  readonly resistanceDropPerProfile?: number;
}

export interface FamilyData {
  /** Same id as the target profile that is strong against it. */
  readonly id: string;
  /** Viruses: exposed and hidden phases; a hidden virion may copy itself. */
  readonly hiding?: {
    readonly exposedSeconds: number;
    readonly hiddenSeconds: number;
    readonly copyChance: number;
  };
  /** Bacteria: every `seconds`, each one above `above` of its HP splits. */
  readonly splitting?: { readonly seconds: number; readonly above: number };
  /** Parasites: every attack hits the whole squad. */
  readonly hitsAll?: boolean;
  /** Copies and splits stop at this multiple of the starting count. */
  readonly maxCountFactor: number;
  /** Antigenic drift: every `everyWaves` first clears, older defenders deal less damage. */
  readonly drift?: { readonly everyWaves: number; readonly damageFactor: number };
  /** Resistance gained per cleared wave against the profile that dealt the most damage. */
  readonly adaptation?: { readonly perWave: number; readonly max: number };
}

export interface RegionData {
  readonly id: string;
  readonly family: string;
  readonly waves: number;
  /** Per wave, enemy HP and damage grow by these factors. */
  readonly scaling: { readonly hp: number; readonly damage: number };
  readonly mucosal: boolean;
  readonly unlock?: Unlock;
  readonly count: { readonly base: number; readonly perWaves: number };
  readonly enemy: EnemyData;
  readonly guardian?: {
    readonly every: number;
    readonly escorts: number;
    readonly enemy: EnemyData;
  };
  readonly boss: EnemyData;
}

export interface PathogenData {
  readonly families: readonly FamilyData[];
  readonly regions: readonly RegionData[];
}

export const HARMONY_STATES = ['balanced', 'inflamed', 'flare', 'crisis'] as const;
export type HarmonyStateId = (typeof HARMONY_STATES)[number];

/** Symptoms while the colony's hidden harmony is at least `from`. */
export interface HarmonyStateData {
  readonly id: HarmonyStateId;
  readonly from: number;
  readonly producerFactor: number;
  /** Factor on the breeding speed. */
  readonly breedingFactor: number;
  /** Factor on the natural regeneration of Soma Integrity. */
  readonly somaPerMinuteFactor: number;
  readonly somaDrainPerMinute: number;
  /** Cells with low self-tolerance leave the colony, one at a time. */
  readonly defection?: { readonly everySeconds: number; readonly belowTolerance: number };
}

export interface ToleranceData {
  readonly harmony: {
    readonly start: number;
    readonly everySeconds: number;
    /** Share of the distance to the colony's mean self-tolerance covered per interval. */
    readonly share: number;
    /** How many times Vela and Thal count in the mean. */
    readonly pairWeight: number;
    readonly friendlyFireLoss: number;
  };
  /** From high to low harmony; the last one starts at 0. */
  readonly states: readonly HarmonyStateData[];
  /** The drain alone never pushes Soma Integrity below this value. */
  readonly somaDrainFloor: number;
  /** Lower bounds of the bands the Screening Station shows. */
  readonly bands: {
    readonly medium: number;
    readonly high: number;
    /** Smallest difference to the parent that shows as an arrow. */
    readonly trendStep: number;
  };
  /** What happens when Soma Integrity reaches 0. */
  readonly collapse: {
    readonly restSeconds: number;
    readonly somaAfter: number;
    readonly resourceLoss: number;
    /** Share of the way back to the starting harmony. */
    readonly harmonyRecovery: number;
  };
}

/** Counters kept in the game state (state.stats); story conditions can read them. */
export const STAT_IDS = [
  'born',
  'promoted',
  'recycled',
  'assigned',
  'retired',
  'battles',
  'victories',
  'defeats',
  'friendlyFire',
  'primed',
  'defected',
  'collapses',
] as const;
export type StatId = (typeof STAT_IDS)[number];

/** One condition of a story event or tutorial goal. */
export type Condition =
  | { readonly type: 'stat'; readonly stat: StatId; readonly min: number }
  | { readonly type: 'cleared'; readonly region: string; readonly wave: number }
  | {
      readonly type: 'role';
      readonly role: 'producer' | 'supplier' | 'defender';
      readonly min: number;
    }
  | { readonly type: 'building'; readonly building: string; readonly min: number }
  | { readonly type: 'memoryCells'; readonly min: number }
  | { readonly type: 'flag'; readonly flag: string }
  | { readonly type: 'harmonyBelow'; readonly value: number }
  | { readonly type: 'harmonyAtLeast'; readonly value: number };

export const SPEAKERS = ['narrator', 'mnemos', 'vela', 'thal'] as const;
export type Speaker = (typeof SPEAKERS)[number];

/** A scene that fires once, as soon as all its conditions hold; its id then counts as a flag. */
export interface StoryEventData {
  readonly id: string;
  readonly act: number;
  /** The speaker of each line; the texts are story.<id>.<line number>. */
  readonly lines: readonly Speaker[];
  readonly when: readonly Condition[];
  /** Further flags the event sets. */
  readonly sets: readonly string[];
  /** The scene opens by itself instead of waiting in the story bar. */
  readonly opens: boolean;
}

export const GOAL_SCREENS = ['hive', 'colony', 'battle'] as const;

/** One step of the tutorial; goals are worked through in order. */
export interface GoalData {
  readonly id: string;
  /** Where the player reaches the goal. */
  readonly screen: (typeof GOAL_SCREENS)[number];
  readonly done: readonly Condition[];
  /** Players this far are past the goal. */
  readonly skip?: Unlock;
}

export interface StoryData {
  readonly events: readonly StoryEventData[];
  readonly goals: readonly GoalData[];
}

export interface GameData {
  readonly traits: readonly Trait[];
  readonly breeding: BreedingData;
  readonly colony: ColonyData;
  readonly battle: BattleData;
  readonly pathogens: PathogenData;
  readonly tolerance: ToleranceData;
  readonly story: StoryData;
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

function nonNegative(value: Json, path: string): number {
  const n = num(value, path);
  if (n < 0) fail(path, 'must not be negative');
  return n;
}

function positiveNum(value: Json, path: string): number {
  const n = num(value, path);
  if (n <= 0) fail(path, 'must be above 0');
  return n;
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

function stepMutation(value: Json, path: string): StepMutation {
  const o = obj(value, path);
  onlyKeys(o, ['chance', 'factor', 'add'], path);
  const c = chance(o.chance, `${path}.chance`);
  if ((o.factor === undefined) === (o.add === undefined))
    fail(path, 'exactly one of factor and add expected');
  return o.factor !== undefined
    ? { chance: c, factor: range(o.factor, `${path}.factor`) }
    : { chance: c, add: range(o.add, `${path}.add`) };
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
          : { drift: stepMutation(mutation.drift, `${path}.mutation.drift`) }),
        ...(mutation.leap === undefined
          ? {}
          : { leap: stepMutation(mutation.leap, `${path}.mutation.leap`) }),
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
    ['$schema', 'tickRate', 'interval', 'recycleAminoAcids', 'toleranceCost', 'save', 'founders'],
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
  onlyKeys(
    interval,
    ['trait', 'baseSeconds', 'proReference', 'exponent', 'minSeconds'],
    `${p}.interval`,
  );
  const speedTrait = traits.find((t) => t.id === interval.trait);
  if (!speedTrait || speedTrait.kind !== 'numeric')
    fail(`${p}.interval.trait`, 'numeric trait id expected');
  const cost = obj(o.toleranceCost, `${p}.toleranceCost`);
  onlyKeys(cost, ['trait', 'amount'], `${p}.toleranceCost`);
  const costTrait = traits.find((t) => t.id === cost.trait);
  if (!costTrait || costTrait.kind !== 'numeric')
    fail(`${p}.toleranceCost.trait`, 'numeric trait id expected');
  const save = obj(o.save, `${p}.save`);
  onlyKeys(
    save,
    ['autosaveSeconds', 'exactSeconds', 'offlineCapSeconds', 'projectionStepSeconds'],
    `${p}.save`,
  );
  const exact = nonNegative(save.exactSeconds, `${p}.save.exactSeconds`);
  const offlineCap = nonNegative(save.offlineCapSeconds, `${p}.save.offlineCapSeconds`);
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
      exponent: positive(interval.exponent, `${p}.interval.exponent`),
      minSeconds: positive(interval.minSeconds, `${p}.interval.minSeconds`),
    },
    recycleAminoAcids: recycle,
    toleranceCost: {
      trait: cost.trait as string,
      amount: range(cost.amount, `${p}.toleranceCost.amount`),
    },
    save: {
      autosaveSeconds: positive(save.autosaveSeconds, `${p}.save.autosaveSeconds`),
      exactSeconds: exact,
      offlineCapSeconds: offlineCap,
      projectionStepSeconds: positive(
        save.projectionStepSeconds,
        `${p}.save.projectionStepSeconds`,
      ),
    },
    founders: {
      B: founderGenome(founders.B, `${p}.founders.B`, traits),
      T: founderGenome(founders.T, `${p}.founders.T`, traits),
    },
  };
}

function numericTraitId(value: Json, path: string, traits: readonly Trait[]): string {
  const found = traits.find((t) => t.id === value);
  if (!found || found.kind !== 'numeric') fail(path, 'numeric trait id expected');
  return found.id;
}

function resourceId(value: Json, path: string): ResourceId {
  if (!(RESOURCES as readonly Json[]).includes(value))
    fail(path, `one of ${RESOURCES.join(', ')} expected`);
  return value as ResourceId;
}

function amount(value: Json, path: string) {
  const o = obj(value, path);
  onlyKeys(o, ['resource', 'amount'], path);
  return {
    resource: resourceId(o.resource, `${path}.resource`),
    amount: positiveNum(o.amount, `${path}.amount`),
  };
}

function wholeNonNegative(value: Json, path: string): number {
  const n = nonNegative(value, path);
  if (!Number.isInteger(n)) fail(path, 'whole number expected');
  return n;
}

function unlock(value: Json, path: string): Unlock {
  const o = obj(value, path);
  onlyKeys(o, ['region', 'wave'], path);
  if (typeof o.region !== 'string') fail(`${path}.region`, 'region id expected');
  return { region: o.region, wave: wholeNonNegative(o.wave, `${path}.wave`) };
}

function costs(value: Json, path: string): Amounts {
  const o = obj(value, path);
  const cost: Partial<Record<ResourceId, number>> = {};
  for (const [key, v] of Object.entries(o)) {
    cost[resourceId(key, `${path}.${key}`)] = nonNegative(v, `${path}.${key}`);
  }
  return cost;
}

function building(value: Json, path: string): BuildingData {
  const o = obj(value, path);
  onlyKeys(o, ['id', 'slot', 'start', 'max', 'cost', 'factor', 'unlock'], path);
  if (typeof o.id !== 'string' || !/^[a-z][A-Za-z]*$/.test(o.id))
    fail(`${path}.id`, 'camelCase id expected');
  if (!(SLOT_KINDS as readonly Json[]).includes(o.slot))
    fail(`${path}.slot`, `one of ${SLOT_KINDS.join(', ')} expected`);
  const cost = costs(o.cost, `${path}.cost`);
  if (Object.keys(cost).length === 0) fail(`${path}.cost`, 'at least one resource expected');
  const factor = num(o.factor, `${path}.factor`);
  if (factor < 1) fail(`${path}.factor`, 'must be at least 1');
  const start = wholeNonNegative(o.start, `${path}.start`);
  const result: BuildingData = {
    id: o.id,
    slot: o.slot as SlotKind,
    start,
    ...(o.max === undefined ? {} : { max: wholeNonNegative(o.max, `${path}.max`) }),
    cost,
    factor,
    ...(o.unlock === undefined ? {} : { unlock: unlock(o.unlock, `${path}.unlock`) }),
  };
  if (result.max !== undefined && result.max < start) fail(`${path}.max`, 'below start');
  return result;
}

export function parseColony(value: Json, traits: readonly Trait[]): ColonyData {
  const p = 'colony.json';
  const o = obj(value, p);
  onlyKeys(
    o,
    [
      '$schema',
      'producer',
      'supplier',
      'lifespan',
      'releaseAminoAcids',
      'archiveSlots',
      'buildings',
    ],
    p,
  );
  const producer = obj(o.producer, `${p}.producer`);
  onlyKeys(producer, ['trait', 'resource', 'baseRate', 'reference', 'exponent'], `${p}.producer`);
  const supplier = obj(o.supplier, `${p}.supplier`);
  onlyKeys(supplier, ['trait', 'input', 'output', 'baseSeconds', 'reference'], `${p}.supplier`);
  const lifespan = obj(o.lifespan, `${p}.lifespan`);
  onlyKeys(lifespan, ['trait', 'secondsPerUnit'], `${p}.lifespan`);
  if (!Array.isArray(o.buildings) || o.buildings.length === 0)
    fail(`${p}.buildings`, 'non-empty list expected');
  const buildings = o.buildings.map((b, i) => building(b, `${p}.buildings[${i}]`));
  for (const kind of SLOT_KINDS) {
    const count = buildings.filter((b) => b.slot === kind).length;
    if (count !== 1) fail(`${p}.buildings`, `exactly one building for ${kind} slots expected`);
  }
  if (new Set(buildings.map((b) => b.id)).size !== buildings.length)
    fail(`${p}.buildings`, 'duplicate building id');
  const chamber = buildings.find((b) => b.slot === 'chamber')!;
  if (chamber.start < 1) fail(`${p}.buildings`, 'the Selection Chamber needs at least one place');
  return {
    producer: {
      trait: numericTraitId(producer.trait, `${p}.producer.trait`, traits),
      resource: resourceId(producer.resource, `${p}.producer.resource`),
      baseRate: nonNegative(producer.baseRate, `${p}.producer.baseRate`),
      reference: positiveNum(producer.reference, `${p}.producer.reference`),
      exponent: positiveNum(producer.exponent, `${p}.producer.exponent`),
    },
    supplier: {
      trait: numericTraitId(supplier.trait, `${p}.supplier.trait`, traits),
      input: amount(supplier.input, `${p}.supplier.input`),
      output: amount(supplier.output, `${p}.supplier.output`),
      baseSeconds: positiveNum(supplier.baseSeconds, `${p}.supplier.baseSeconds`),
      reference: positiveNum(supplier.reference, `${p}.supplier.reference`),
    },
    lifespan: {
      trait: numericTraitId(lifespan.trait, `${p}.lifespan.trait`, traits),
      secondsPerUnit: positiveNum(lifespan.secondsPerUnit, `${p}.lifespan.secondsPerUnit`),
    },
    releaseAminoAcids: nonNegative(o.releaseAminoAcids, `${p}.releaseAminoAcids`),
    archiveSlots: wholeNonNegative(o.archiveSlots, `${p}.archiveSlots`),
    buildings,
  };
}

/**
 * Reads an object whose properties are all numbers: `required` must be present,
 * `optional` may be; any other property is an error.
 */
function numbers<R extends string, O extends string = never>(
  value: Json,
  path: string,
  required: readonly R[],
  optional: readonly O[] = [],
  check: (n: Json, path: string) => number = nonNegative,
  /** Further properties that the caller reads itself. */
  allow: readonly string[] = [],
): Record<R, number> & Partial<Record<O, number>> {
  const o = obj(value, path);
  onlyKeys(o, [...required, ...optional, ...allow], path);
  const out: Record<string, number> = {};
  for (const key of required) out[key] = check(o[key], `${path}.${key}`);
  for (const key of optional) if (o[key] !== undefined) out[key] = check(o[key], `${path}.${key}`);
  return out as Record<R, number> & Partial<Record<O, number>>;
}

function isotype(value: Json, path: string): IsotypeData {
  const o = obj(value, path);
  onlyKeys(
    o,
    [
      'id',
      'damage',
      'hp',
      'attackSeconds',
      'targets',
      'cost',
      'unlock',
      'mucosalBonus',
      'armourFactor',
      'toleranceOffset',
    ],
    path,
  );
  if (typeof o.id !== 'string' || !/^Ig[A-Z]$/.test(o.id))
    fail(`${path}.id`, 'isotype id expected');
  const targets = wholeNonNegative(o.targets, `${path}.targets`);
  if (targets < 1) fail(`${path}.targets`, 'at least 1 expected');
  return {
    id: o.id,
    damage: positiveNum(o.damage, `${path}.damage`),
    hp: positiveNum(o.hp, `${path}.hp`),
    attackSeconds: positiveNum(o.attackSeconds, `${path}.attackSeconds`),
    targets,
    cost: costs(o.cost, `${path}.cost`),
    ...(o.unlock === undefined ? {} : { unlock: unlock(o.unlock, `${path}.unlock`) }),
    ...(o.mucosalBonus === undefined
      ? {}
      : { mucosalBonus: positiveNum(o.mucosalBonus, `${path}.mucosalBonus`) }),
    ...(o.armourFactor === undefined
      ? {}
      : { armourFactor: nonNegative(o.armourFactor, `${path}.armourFactor`) }),
    ...(o.toleranceOffset === undefined
      ? {}
      : { toleranceOffset: num(o.toleranceOffset, `${path}.toleranceOffset`) }),
  };
}

export function parseBattle(value: Json, traits: readonly Trait[]): BattleData {
  const p = 'battle.json';
  const o = obj(value, p);
  onlyKeys(
    o,
    [
      '$schema',
      'timeLimitSeconds',
      'recoverySeconds',
      'hpPerStability',
      'traits',
      'profileFactor',
      'isotypes',
      'specials',
      'friendlyFire',
      'exhaustionLifespanLoss',
      'soma',
      'rewards',
      'memory',
      'priming',
      'autoBattle',
    ],
    p,
  );
  const tr = obj(o.traits, `${p}.traits`);
  const keys = [
    'affinity',
    'stability',
    'profile',
    'tolerance',
    'neutralization',
    'tagging',
    'complement',
  ] as const;
  onlyKeys(tr, keys, `${p}.traits`);
  const traitMap: Record<string, string> = {};
  for (const key of keys) {
    const found = traits.find((t) => t.id === tr[key]);
    if (!found) fail(`${p}.traits.${key}`, 'trait id expected');
    if ((key === 'profile') !== (found.kind === 'profile'))
      fail(`${p}.traits.${key}`, 'wrong kind of trait');
    traitMap[key] = found.id;
  }
  if (!Array.isArray(o.isotypes) || o.isotypes.length === 0)
    fail(`${p}.isotypes`, 'non-empty list expected');
  const isotypes = o.isotypes.map((v, i) => isotype(v, `${p}.isotypes[${i}]`));
  if (new Set(isotypes.map((i) => i.id)).size !== isotypes.length)
    fail(`${p}.isotypes`, 'duplicate isotype id');
  if (isotypes[0]!.unlock || Object.keys(isotypes[0]!.cost).length > 0)
    fail(`${p}.isotypes[0]`, 'the first isotype is the free default');
  const specials = obj(o.specials, `${p}.specials`);
  onlyKeys(specials, ['neutralization', 'tagging', 'complement'], `${p}.specials`);
  const priming = obj(o.priming, `${p}.priming`);
  onlyKeys(priming, ['cost', 'offspring', 'flipChance', 'unlock'], `${p}.priming`);
  const auto = numbers(
    o.autoBattle,
    `${p}.autoBattle`,
    ['minSoma', 'projectionSeconds'],
    [],
    positiveNum,
    ['unlock'],
  );
  const autoUnlock = obj(o.autoBattle, `${p}.autoBattle`).unlock;
  return {
    timeLimitSeconds: positiveNum(o.timeLimitSeconds, `${p}.timeLimitSeconds`),
    recoverySeconds: nonNegative(o.recoverySeconds, `${p}.recoverySeconds`),
    hpPerStability: positiveNum(o.hpPerStability, `${p}.hpPerStability`),
    traits: traitMap as BattleData['traits'],
    profileFactor: numbers(o.profileFactor, `${p}.profileFactor`, ['match', 'neutral', 'other']),
    isotypes,
    specials: {
      neutralization: numbers(specials.neutralization, `${p}.specials.neutralization`, [
        'reference',
        'bossDamage',
      ]),
      tagging: numbers(specials.tagging, `${p}.specials.tagging`, [
        'reference',
        'seconds',
        'bonus',
      ]),
      complement: numbers(specials.complement, `${p}.specials.complement`, ['reference', 'share']),
    },
    friendlyFire: numbers(o.friendlyFire, `${p}.friendlyFire`, [
      'threshold',
      'divisor',
      'somaLoss',
    ]),
    exhaustionLifespanLoss: chance(o.exhaustionLifespanLoss, `${p}.exhaustionLifespanLoss`),
    soma: numbers(o.soma, `${p}.soma`, ['start', 'max', 'regenPerMinute', 'lossPerDefeat']),
    rewards: numbers(o.rewards, `${p}.rewards`, [
      'aminoAcids',
      'factor',
      'antigens',
      'guardianAntigens',
      'bossAntigens',
    ]),
    memory: numbers(o.memory, `${p}.memory`, ['winsNeeded', 'max', 'damageBonus']),
    priming: {
      cost: positiveNum(priming.cost, `${p}.priming.cost`),
      offspring: wholeNonNegative(priming.offspring, `${p}.priming.offspring`),
      flipChance: chance(priming.flipChance, `${p}.priming.flipChance`),
      ...(priming.unlock === undefined
        ? {}
        : { unlock: unlock(priming.unlock, `${p}.priming.unlock`) }),
    },
    autoBattle: {
      ...auto,
      ...(autoUnlock === undefined ? {} : { unlock: unlock(autoUnlock, `${p}.autoBattle.unlock`) }),
    },
  };
}

function enemy(value: Json, path: string): EnemyData {
  const o = obj(value, path);
  if (typeof o.id !== 'string' || !/^[a-z][A-Za-z]*$/.test(o.id))
    fail(`${path}.id`, 'camelCase id expected');
  const n = numbers(
    o,
    path,
    ['hp', 'damage', 'attackSeconds'],
    ['armour', 'armourPerWave', 'resistance', 'resistanceDropPerProfile'],
    nonNegative,
    ['id'],
  );
  if (n.hp <= 0) fail(`${path}.hp`, 'must be above 0');
  if (n.attackSeconds <= 0) fail(`${path}.attackSeconds`, 'must be above 0');
  if (n.resistance !== undefined && n.resistance >= 1)
    fail(`${path}.resistance`, 'below 1 expected');
  return { id: o.id, ...n };
}

function family(value: Json, path: string, profiles: readonly string[]): FamilyData {
  const o = obj(value, path);
  onlyKeys(
    o,
    ['id', 'hiding', 'splitting', 'hitsAll', 'maxCountFactor', 'drift', 'adaptation'],
    path,
  );
  if (typeof o.id !== 'string' || !profiles.includes(o.id))
    fail(`${path}.id`, 'a specialist target profile expected');
  if (o.hitsAll !== undefined && typeof o.hitsAll !== 'boolean')
    fail(`${path}.hitsAll`, 'boolean expected');
  const maxCountFactor = num(o.maxCountFactor, `${path}.maxCountFactor`);
  if (maxCountFactor < 1) fail(`${path}.maxCountFactor`, 'at least 1 expected');
  const result: FamilyData = {
    id: o.id,
    maxCountFactor,
    ...(o.hiding === undefined
      ? {}
      : {
          hiding: numbers(o.hiding, `${path}.hiding`, [
            'exposedSeconds',
            'hiddenSeconds',
            'copyChance',
          ]),
        }),
    ...(o.splitting === undefined
      ? {}
      : { splitting: numbers(o.splitting, `${path}.splitting`, ['seconds', 'above']) }),
    ...(o.hitsAll === undefined ? {} : { hitsAll: o.hitsAll }),
    ...(o.drift === undefined
      ? {}
      : { drift: numbers(o.drift, `${path}.drift`, ['everyWaves', 'damageFactor']) }),
    ...(o.adaptation === undefined
      ? {}
      : { adaptation: numbers(o.adaptation, `${path}.adaptation`, ['perWave', 'max']) }),
  };
  if (result.hiding && result.hiding.exposedSeconds <= 0)
    fail(`${path}.hiding.exposedSeconds`, 'must be above 0');
  if (result.hiding && result.hiding.copyChance > 1)
    fail(`${path}.hiding.copyChance`, 'chance must be between 0 and 1');
  if (result.splitting && result.splitting.seconds <= 0)
    fail(`${path}.splitting.seconds`, 'must be above 0');
  if (result.drift && (result.drift.everyWaves < 1 || !Number.isInteger(result.drift.everyWaves)))
    fail(`${path}.drift.everyWaves`, 'whole number of at least 1 expected');
  return result;
}

function region(value: Json, path: string, families: readonly FamilyData[]): RegionData {
  const o = obj(value, path);
  onlyKeys(
    o,
    ['id', 'family', 'waves', 'scaling', 'mucosal', 'unlock', 'count', 'enemy', 'guardian', 'boss'],
    path,
  );
  if (typeof o.id !== 'string' || !/^[a-z][A-Za-z]*$/.test(o.id))
    fail(`${path}.id`, 'camelCase id expected');
  if (!families.some((f) => f.id === o.family)) fail(`${path}.family`, 'known family expected');
  if (typeof o.mucosal !== 'boolean') fail(`${path}.mucosal`, 'boolean expected');
  const waves = wholeNonNegative(o.waves, `${path}.waves`);
  if (waves < 1) fail(`${path}.waves`, 'at least 1 expected');
  const scaling = numbers(o.scaling, `${path}.scaling`, ['hp', 'damage']);
  if (scaling.hp < 1 || scaling.damage < 1) fail(`${path}.scaling`, 'must be at least 1');
  const count = numbers(o.count, `${path}.count`, ['base', 'perWaves'], [], wholeNonNegative);
  if (count.base < 1 || count.perWaves < 1) fail(`${path}.count`, 'at least 1 expected');
  let guardian: RegionData['guardian'];
  if (o.guardian !== undefined) {
    const g = obj(o.guardian, `${path}.guardian`);
    onlyKeys(g, ['every', 'escorts', 'enemy'], `${path}.guardian`);
    const every = wholeNonNegative(g.every, `${path}.guardian.every`);
    if (every < 1) fail(`${path}.guardian.every`, 'at least 1 expected');
    guardian = {
      every,
      escorts: wholeNonNegative(g.escorts, `${path}.guardian.escorts`),
      enemy: enemy(g.enemy, `${path}.guardian.enemy`),
    };
  }
  return {
    id: o.id,
    family: o.family as string,
    waves,
    scaling,
    mucosal: o.mucosal,
    ...(o.unlock === undefined ? {} : { unlock: unlock(o.unlock, `${path}.unlock`) }),
    count,
    enemy: enemy(o.enemy, `${path}.enemy`),
    ...(guardian ? { guardian } : {}),
    boss: enemy(o.boss, `${path}.boss`),
  };
}

export function parsePathogens(
  value: Json,
  traits: readonly Trait[],
  profileTrait: string,
): PathogenData {
  const p = 'pathogens.json';
  const o = obj(value, p);
  onlyKeys(o, ['$schema', 'families', 'regions'], p);
  const profile = traits.find((t) => t.id === profileTrait);
  if (!profile || profile.kind !== 'profile') fail(p, 'battle.json needs a profile trait');
  const specialists = profile.values.filter((v) => v !== profile.recessive);
  if (!Array.isArray(o.families) || o.families.length === 0)
    fail(`${p}.families`, 'non-empty list expected');
  const families = o.families.map((f, i) => family(f, `${p}.families[${i}]`, specialists));
  if (new Set(families.map((f) => f.id)).size !== families.length)
    fail(`${p}.families`, 'duplicate family id');
  if (!Array.isArray(o.regions) || o.regions.length === 0)
    fail(`${p}.regions`, 'non-empty list expected');
  const regions = o.regions.map((r, i) => region(r, `${p}.regions[${i}]`, families));
  if (new Set(regions.map((r) => r.id)).size !== regions.length)
    fail(`${p}.regions`, 'duplicate region id');
  if (regions[0]!.unlock) fail(`${p}.regions[0]`, 'the first region is open from the start');
  return { families, regions };
}

function oneOf<T extends string>(value: Json, options: readonly T[], path: string): T {
  if (!(options as readonly Json[]).includes(value))
    fail(path, `one of ${options.join(', ')} expected`);
  return value as T;
}

function list(value: Json, path: string): readonly Json[] {
  if (!Array.isArray(value)) fail(path, 'list expected');
  return value;
}

/** Ids of story events, goals and flags. */
function storyId(value: Json, path: string): string {
  if (typeof value !== 'string' || !/^[a-z][A-Za-z0-9]*$/.test(value))
    fail(path, 'camelCase id expected');
  return value;
}

function percentage(value: Json, path: string): number {
  const n = nonNegative(value, path);
  if (n > 100) fail(path, 'between 0 and 100 expected');
  return n;
}

export function parseTolerance(value: Json): ToleranceData {
  const p = 'tolerance.json';
  const o = obj(value, p);
  onlyKeys(o, ['$schema', 'harmony', 'states', 'somaDrainFloor', 'bands', 'collapse'], p);
  const harmony = numbers(o.harmony, `${p}.harmony`, [
    'start',
    'everySeconds',
    'share',
    'pairWeight',
    'friendlyFireLoss',
  ]);
  percentage(harmony.start, `${p}.harmony.start`);
  positiveNum(harmony.everySeconds, `${p}.harmony.everySeconds`);
  chance(harmony.share, `${p}.harmony.share`);
  const states = list(o.states, `${p}.states`).map((v, i): HarmonyStateData => {
    const path = `${p}.states[${i}]`;
    const n = numbers(
      v,
      path,
      ['from', 'producerFactor', 'breedingFactor', 'somaPerMinuteFactor', 'somaDrainPerMinute'],
      [],
      nonNegative,
      ['id', 'defection'],
    );
    positiveNum(n.breedingFactor, `${path}.breedingFactor`);
    const s = obj(v, path);
    const defection =
      s.defection === undefined
        ? undefined
        : numbers(s.defection, `${path}.defection`, ['everySeconds', 'belowTolerance']);
    if (defection) positiveNum(defection.everySeconds, `${path}.defection.everySeconds`);
    return {
      id: oneOf(s.id, HARMONY_STATES, `${path}.id`),
      ...n,
      ...(defection ? { defection } : {}),
    };
  });
  if (states.length === 0 || states[states.length - 1]!.from !== 0)
    fail(`${p}.states`, 'the last state must start at 0');
  if (states.some((s, i) => i > 0 && s.from >= states[i - 1]!.from))
    fail(`${p}.states`, 'states must go from high to low harmony');
  const bands = numbers(o.bands, `${p}.bands`, ['medium', 'high', 'trendStep']);
  if (bands.medium > bands.high) fail(`${p}.bands`, 'medium above high');
  const collapse = numbers(o.collapse, `${p}.collapse`, [
    'restSeconds',
    'somaAfter',
    'resourceLoss',
    'harmonyRecovery',
  ]);
  positiveNum(collapse.somaAfter, `${p}.collapse.somaAfter`);
  chance(collapse.resourceLoss, `${p}.collapse.resourceLoss`);
  chance(collapse.harmonyRecovery, `${p}.collapse.harmonyRecovery`);
  return {
    harmony,
    states,
    somaDrainFloor: nonNegative(o.somaDrainFloor, `${p}.somaDrainFloor`),
    bands,
    collapse,
  };
}

/** The properties of each condition type besides `type`. */
const CONDITION_KEYS: Readonly<Record<Condition['type'], readonly string[]>> = {
  stat: ['stat', 'min'],
  cleared: ['region', 'wave'],
  role: ['role', 'min'],
  building: ['building', 'min'],
  memoryCells: ['min'],
  flag: ['flag'],
  harmonyBelow: ['value'],
  harmonyAtLeast: ['value'],
};

function condition(value: Json, path: string): Condition {
  const o = obj(value, path);
  const type = oneOf(o.type, Object.keys(CONDITION_KEYS) as Condition['type'][], `${path}.type`);
  onlyKeys(o, ['type', ...CONDITION_KEYS[type]], path);
  const min = () => {
    const n = wholeNonNegative(o.min, `${path}.min`);
    if (n < 1) fail(`${path}.min`, 'at least 1 expected');
    return n;
  };
  switch (type) {
    case 'stat':
      return { type, stat: oneOf(o.stat, STAT_IDS, `${path}.stat`), min: min() };
    case 'cleared':
      return { type, ...unlock({ region: o.region, wave: o.wave }, path) };
    case 'role':
      return {
        type,
        role: oneOf(o.role, ['producer', 'supplier', 'defender'], `${path}.role`),
        min: min(),
      };
    case 'building':
      return { type, building: storyId(o.building, `${path}.building`), min: min() };
    case 'memoryCells':
      return { type, min: min() };
    case 'flag':
      return { type, flag: storyId(o.flag, `${path}.flag`) };
    case 'harmonyBelow':
    case 'harmonyAtLeast':
      return { type, value: percentage(o.value, `${path}.value`) };
  }
}

export function parseStory(value: Json): StoryData {
  const p = 'story.json';
  const o = obj(value, p);
  onlyKeys(o, ['$schema', 'events', 'goals'], p);
  const conditions = (v: Json, path: string) =>
    list(v, path).map((c, i) => condition(c, `${path}[${i}]`));
  const events = list(o.events, `${p}.events`).map((v, i): StoryEventData => {
    const path = `${p}.events[${i}]`;
    const e = obj(v, path);
    onlyKeys(e, ['id', 'act', 'lines', 'when', 'sets', 'opens'], path);
    if (e.opens !== undefined && typeof e.opens !== 'boolean')
      fail(`${path}.opens`, 'boolean expected');
    const lines = list(e.lines, `${path}.lines`);
    if (lines.length === 0) fail(`${path}.lines`, 'at least one line expected');
    return {
      id: storyId(e.id, `${path}.id`),
      act: positiveNum(e.act, `${path}.act`),
      lines: lines.map((s, n) => oneOf(s, SPEAKERS, `${path}.lines[${n}]`)),
      when: conditions(e.when, `${path}.when`),
      sets: list(e.sets ?? [], `${path}.sets`).map((s, n) => storyId(s, `${path}.sets[${n}]`)),
      opens: e.opens ?? false,
    };
  });
  const goals = list(o.goals, `${p}.goals`).map((v, i): GoalData => {
    const path = `${p}.goals[${i}]`;
    const g = obj(v, path);
    onlyKeys(g, ['id', 'screen', 'done', 'skip'], path);
    const done = conditions(g.done, `${path}.done`);
    if (done.length === 0) fail(`${path}.done`, 'at least one condition expected');
    return {
      id: storyId(g.id, `${path}.id`),
      screen: oneOf(g.screen, GOAL_SCREENS, `${path}.screen`),
      done,
      ...(g.skip === undefined ? {} : { skip: unlock(g.skip, `${path}.skip`) }),
    };
  });
  for (const [name, ids] of [
    ['events', events.map((e) => e.id)],
    ['goals', goals.map((g) => g.id)],
  ] as const) {
    if (new Set(ids).size !== ids.length) fail(`${p}.${name}`, 'duplicate id');
  }
  return { events, goals };
}

/** Conditions must name buildings and flags that exist. */
function checkConditions(data: GameData): void {
  const flags = new Set(data.story.events.flatMap((e) => [e.id, ...e.sets]));
  const check = (c: Condition, path: string) => {
    if (c.type === 'building' && !data.colony.buildings.some((b) => b.id === c.building))
      fail(`${path}.building`, `unknown building ${c.building}`);
    if (c.type === 'flag' && !flags.has(c.flag)) fail(`${path}.flag`, `unknown flag ${c.flag}`);
  };
  data.story.events.forEach((e, i) =>
    e.when.forEach((c, n) => check(c, `story.json.events[${i}].when[${n}]`)),
  );
  data.story.goals.forEach((g, i) =>
    g.done.forEach((c, n) => check(c, `story.json.goals[${i}].done[${n}]`)),
  );
}

/** Every unlock must name a known region and a wave it has. */
function checkUnlocks(data: GameData): void {
  const check = (u: Unlock | undefined, path: string) => {
    if (!u) return;
    const r = data.pathogens.regions.find((x) => x.id === u.region);
    if (!r) fail(`${path}.region`, `unknown region ${u.region}`);
    if (u.wave < 1 || u.wave > r.waves) fail(`${path}.wave`, `wave 1–${r.waves} expected`);
  };
  data.colony.buildings.forEach((b, i) => check(b.unlock, `colony.json.buildings[${i}].unlock`));
  data.battle.isotypes.forEach((x, i) => check(x.unlock, `battle.json.isotypes[${i}].unlock`));
  check(data.battle.priming.unlock, 'battle.json.priming.unlock');
  check(data.battle.autoBattle.unlock, 'battle.json.autoBattle.unlock');
  data.story.events.forEach((e, i) =>
    e.when.forEach((c, n) => {
      if (c.type === 'cleared') check(c, `story.json.events[${i}].when[${n}]`);
    }),
  );
  data.story.goals.forEach((g, i) => {
    check(g.skip, `story.json.goals[${i}].skip`);
    g.done.forEach((c, n) => {
      if (c.type === 'cleared') check(c, `story.json.goals[${i}].done[${n}]`);
    });
  });
  data.pathogens.regions.forEach((r, i) => check(r.unlock, `pathogens.json.regions[${i}].unlock`));
}

export interface RawGameData {
  readonly traits: Json;
  readonly breeding: Json;
  readonly colony: Json;
  readonly battle: Json;
  readonly pathogens: Json;
  readonly tolerance: Json;
  readonly story: Json;
}

export function parseGameData(raw: RawGameData): GameData {
  const traits = parseTraits(raw.traits);
  const battle = parseBattle(raw.battle, traits);
  const data: GameData = {
    traits,
    breeding: parseBreeding(raw.breeding, traits),
    colony: parseColony(raw.colony, traits),
    battle,
    pathogens: parsePathogens(raw.pathogens, traits, battle.traits.profile),
    tolerance: parseTolerance(raw.tolerance),
    story: parseStory(raw.story),
  };
  checkUnlocks(data);
  checkConditions(data);
  return data;
}
