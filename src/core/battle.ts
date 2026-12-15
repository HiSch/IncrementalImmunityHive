// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Battle (GDD: "Combat", "Enemy types"): a deterministic simulation of the
 * defender squad against one wave. The result depends only on the input and
 * the data, so a stored input replays the same battle, log included.
 */

import { traitsOf } from './breeding';
import type {
  EnemyData,
  FamilyData,
  GameData,
  IsotypeData,
  ProfileTrait,
  RegionData,
  Unlock,
} from './data';
import { Rng } from './rng';
import type { GameState, RegionProgress } from './state';

/** One defender as it enters the battle: the values the simulation reads. */
export interface Fighter {
  readonly id: string;
  readonly isotype: string;
  readonly affinity: number;
  readonly stability: number;
  readonly profile: string;
  readonly tolerance: number;
  readonly neutralization: number;
  readonly tagging: number;
  readonly complement: number;
  /** Born before the strain's last antigenic drift. */
  readonly oldStrain: boolean;
  /** Damage bonus from memory cells that fought this family (0.03 = +3 %). */
  readonly memoryBonus: number;
}

/** Everything a battle depends on. */
export interface BattleInput {
  readonly region: string;
  readonly wave: number;
  readonly seed: number;
  readonly squad: readonly Fighter[];
  /** The strain's adapted resistance per target profile. */
  readonly resistance: Readonly<Record<string, number>>;
}

export type EnemyRole = 'basic' | 'guardian' | 'boss';

export interface WaveEnemy extends EnemyData {
  readonly role: EnemyRole;
}

export interface UnitInfo {
  readonly side: 'squad' | 'enemy';
  /** Cell id for defenders, enemy id for pathogens. */
  readonly name: string;
  /** Running number among enemies of the same id (1, 2, …); 0 for defenders. */
  readonly number: number;
  readonly maxHp: number;
  readonly isotype?: string;
  readonly role?: EnemyRole;
  /** Tick on which the unit enters the battle. */
  readonly spawnTick: number;
  /** Viruses: the unit is exposed while (tick + offset) mod cycle < exposed. */
  readonly hiding?: { readonly offset: number; readonly cycle: number; readonly exposed: number };
}

export type EventKind =
  /** Defender `a` hits enemy `b` for `amount`; `hp` is what is left. */
  | 'hit'
  /** Complement splash from defender `a` onto enemy `b`. */
  | 'splash'
  /** Defender `a` neutralises enemy `b` (or takes `amount` from a boss). */
  | 'neutralize'
  /** Defender `a` tags enemy `b`. */
  | 'tag'
  /** Defender `a` attacks the body instead (friendly fire). */
  | 'self'
  /** Enemy `a` hits defender `b`. */
  | 'attack'
  /** Defender `a` is exhausted. */
  | 'exhausted'
  /** Enemy `a` is destroyed. */
  | 'defeated'
  /** Enemy `a` appears as a copy or split of enemy `b`. */
  | 'spawn';

export interface BattleEvent {
  readonly t: number;
  readonly kind: EventKind;
  readonly a: number;
  readonly b?: number;
  readonly amount?: number;
  readonly hp?: number;
}

export type Outcome = 'victory' | 'defeat' | 'timeout';

export interface BattleResult {
  readonly outcome: Outcome;
  readonly ticks: number;
  readonly units: readonly UnitInfo[];
  readonly events: readonly BattleEvent[];
  /** Ids of defenders that ended the battle exhausted. */
  readonly exhausted: readonly string[];
  readonly friendlyHits: number;
  /** Damage dealt per target profile, for the strain's adaptation. */
  readonly damageByProfile: Readonly<Record<string, number>>;
}

// ---------------------------------------------------------------------------
// Data lookups and progress

export function regionById(data: GameData, id: string): RegionData | undefined {
  return data.pathogens.regions.find((r) => r.id === id);
}

export function familyOf(data: GameData, region: RegionData): FamilyData {
  return data.pathogens.families.find((f) => f.id === region.family)!;
}

export function isotypeById(data: GameData, id: string): IsotypeData | undefined {
  return data.battle.isotypes.find((i) => i.id === id);
}

export const EMPTY_PROGRESS: RegionProgress = { cleared: 0, resistance: {}, driftTick: 0 };

export function regionProgress(state: GameState, id: string): RegionProgress {
  return state.battle.regions[id] ?? EMPTY_PROGRESS;
}

/** True when the unlock condition holds (no condition: always). */
export function isUnlocked(state: GameState, unlock: Unlock | undefined): boolean {
  return !unlock || regionProgress(state, unlock.region).cleared >= unlock.wave;
}

export function unlockedRegions(state: GameState, data: GameData): readonly RegionData[] {
  return data.pathogens.regions.filter((r) => isUnlocked(state, r.unlock));
}

/** Highest wave the player may start in a region: the next uncleared one. */
export function highestWave(state: GameState, region: RegionData): number {
  return Math.min(region.waves, regionProgress(state, region.id).cleared + 1);
}

/** Wave number counted over all regions in order, for rewards. */
export function globalWave(data: GameData, region: RegionData, wave: number): number {
  let offset = 0;
  for (const r of data.pathogens.regions) {
    if (r.id === region.id) break;
    offset += r.waves;
  }
  return offset + wave;
}

function scaled(enemy: EnemyData, region: RegionData, waves: number): EnemyData {
  return {
    ...enemy,
    hp: enemy.hp * region.scaling.hp ** waves,
    damage: enemy.damage * region.scaling.damage ** waves,
    ...(enemy.armour === undefined
      ? {}
      : { armour: enemy.armour + (enemy.armourPerWave ?? 0) * waves }),
  };
}

/** The enemies of wave `n`: base × scaling^(n − 1); guardian and boss waves bring their leaders. */
export function waveEnemies(region: RegionData, n: number): readonly WaveEnemy[] {
  if (n >= region.waves) return [{ ...region.boss, role: 'boss' }];
  const basic = (): WaveEnemy => ({
    ...scaled(region.enemy, region, n - 1),
    role: 'basic',
  });
  const g = region.guardian;
  if (g && n % g.every === 0) {
    const guardian = scaled(g.enemy, region, n - g.every);
    return [{ ...guardian, role: 'guardian' }, ...Array.from({ length: g.escorts }, basic)];
  }
  const count = region.count.base + Math.floor(n / region.count.perWaves);
  return Array.from({ length: count }, basic);
}

export interface Rewards {
  readonly aminoAcids: number;
  readonly antigens: number;
}

export function waveRewards(data: GameData, region: RegionData, wave: number): Rewards {
  const r = data.battle.rewards;
  const roles = waveEnemies(region, wave).map((e) => e.role);
  return {
    aminoAcids: Math.round(r.aminoAcids * r.factor ** (globalWave(data, region, wave) - 1)),
    antigens: roles.includes('boss')
      ? r.bossAntigens
      : roles.includes('guardian')
        ? r.guardianAntigens
        : r.antigens,
  };
}

/** The squad as it would enter a battle in `region` now. */
export function squadFor(state: GameState, data: GameData, region: RegionData): Fighter[] {
  const tr = data.battle.traits;
  const family = familyOf(data, region);
  const progress = regionProgress(state, region.id);
  const memories = state.colony.memory.filter((m) => m.families.includes(region.family)).length;
  return state.colony.members
    .filter((m) => m.role === 'defender')
    .map((m) => {
      const t = traitsOf(m.cell, data);
      return {
        id: m.cell.id,
        isotype: m.isotype ?? data.battle.isotypes[0]!.id,
        affinity: t[tr.affinity] as number,
        stability: t[tr.stability] as number,
        profile: t[tr.profile] as string,
        tolerance: t[tr.tolerance] as number,
        neutralization: t[tr.neutralization] as number,
        tagging: t[tr.tagging] as number,
        complement: t[tr.complement] as number,
        oldStrain: family.drift !== undefined && m.cell.bornTick < progress.driftTick,
        memoryBonus: memories * data.battle.memory.damageBonus,
      };
    });
}

// ---------------------------------------------------------------------------
// Simulation

/** Diminishing returns: value / (value + reference), never 100 %. */
export function specialChance(value: number, reference: number): number {
  const v = Math.max(0, value);
  return v / (v + reference);
}

/** Friendly-fire chance per attack: max(0, (threshold − TOL) / divisor). */
export function friendlyFireChance(tolerance: number, data: GameData): number {
  const f = data.battle.friendlyFire;
  return Math.max(0, (f.threshold - tolerance) / f.divisor);
}

export function profileFactor(profile: string, family: string, data: GameData): number {
  const pf = data.battle.profileFactor;
  if (profile === family) return pf.match;
  const trait = data.traits.find((t) => t.id === data.battle.traits.profile) as ProfileTrait;
  return profile === trait.recessive ? pf.neutral : pf.other;
}

interface Defender {
  readonly index: number;
  readonly fighter: Fighter;
  readonly iso: IsotypeData;
  readonly interval: number;
  hp: number;
  next: number;
}

interface Enemy {
  readonly index: number;
  readonly data: WaveEnemy;
  readonly maxHp: number;
  readonly interval: number;
  readonly resistance: number;
  readonly hiding?: UnitInfo['hiding'];
  hp: number;
  next: number;
  taggedUntil: number;
}

export function simulateBattle(input: BattleInput, data: GameData): BattleResult {
  const b = data.battle;
  const region = regionById(data, input.region);
  if (!region) throw new Error(`Unknown region ${input.region}`);
  const family = familyOf(data, region);
  const rate = data.breeding.tickRate;
  const ticks = (seconds: number) => Math.max(1, Math.round(seconds * rate));
  const rng = Rng.fromSeed(input.seed);
  const units: UnitInfo[] = [];
  const events: BattleEvent[] = [];
  const numbers = new Map<string, number>();
  const damageByProfile: Record<string, number> = {};
  let friendlyHits = 0;

  const squad: Defender[] = input.squad.map((fighter) => {
    const iso = isotypeById(data, fighter.isotype) ?? b.isotypes[0]!;
    const maxHp = Math.max(1, b.hpPerStability * fighter.stability * iso.hp);
    const index = units.length;
    units.push({
      side: 'squad',
      name: fighter.id,
      number: 0,
      maxHp,
      isotype: iso.id,
      spawnTick: 0,
    });
    const interval = ticks(iso.attackSeconds);
    return { index, fighter, iso, interval, hp: maxHp, next: interval };
  });

  const profiles = new Set(input.squad.map((f) => f.profile)).size;
  const hidingTicks = family.hiding
    ? { exposed: ticks(family.hiding.exposedSeconds), hidden: ticks(family.hiding.hiddenSeconds) }
    : null;
  const enemies: Enemy[] = [];
  const addEnemy = (e: WaveEnemy, t: number, hp: number | null, offset: number | null) => {
    const index = units.length;
    const number = (numbers.get(e.id) ?? 0) + 1;
    numbers.set(e.id, number);
    const hiding = hidingTicks
      ? {
          offset: offset ?? rng.int(hidingTicks.exposed + hidingTicks.hidden),
          cycle: hidingTicks.exposed + hidingTicks.hidden,
          exposed: hidingTicks.exposed,
        }
      : undefined;
    const interval = ticks(e.attackSeconds);
    units.push({
      side: 'enemy',
      name: e.id,
      number,
      maxHp: e.hp,
      role: e.role,
      spawnTick: t,
      ...(hiding ? { hiding } : {}),
    });
    const resistance = Math.max(
      0,
      (e.resistance ?? 0) - (e.resistanceDropPerProfile ?? 0) * profiles,
    );
    const enemy: Enemy = {
      index,
      data: e,
      maxHp: e.hp,
      interval,
      resistance,
      ...(hiding ? { hiding } : {}),
      hp: hp ?? e.hp,
      next: t + interval + rng.int(interval),
      taggedUntil: -1,
    };
    enemies.push(enemy);
    return enemy;
  };
  for (const e of waveEnemies(region, input.wave)) addEnemy(e, 0, null, null);
  const maxCount = Math.max(enemies.length, Math.floor(enemies.length * family.maxCountFactor));

  const exposed = (e: Enemy, t: number) =>
    !e.hiding || (t + e.hiding.offset) % e.hiding.cycle < e.hiding.exposed;
  const alive = () => enemies.filter((e) => e.hp > 0);

  const damageOf = (d: Defender, e: Enemy, t: number): number => {
    const f = d.fighter;
    const adapted = input.resistance[f.profile] ?? 0;
    const resistance = Math.min(0.9, adapted + e.resistance);
    const armour = (e.data.armour ?? 0) * (d.iso.armourFactor ?? 1);
    let dmg =
      Math.max(0, f.affinity) *
      d.iso.damage *
      profileFactor(f.profile, family.id, data) *
      (1 + f.memoryBonus) *
      (1 + (e.taggedUntil >= t ? b.specials.tagging.bonus : 0)) *
      (1 - resistance);
    if (region.mucosal && d.iso.mucosalBonus) dmg *= d.iso.mucosalBonus;
    if (f.oldStrain && family.drift) dmg *= family.drift.damageFactor;
    return Math.max(1, dmg - armour);
  };

  const wound = (d: Defender, e: Enemy, amount: number, t: number, kind: EventKind) => {
    const dealt = Math.min(e.hp, amount);
    e.hp -= dealt;
    damageByProfile[d.fighter.profile] = (damageByProfile[d.fighter.profile] ?? 0) + dealt;
    events.push({ t, kind, a: d.index, b: e.index, amount, hp: Math.max(0, e.hp) });
    if (e.hp <= 0) events.push({ t, kind: 'defeated', a: e.index });
  };

  const limit = ticks(b.timeLimitSeconds);
  const splitTicks = family.splitting ? ticks(family.splitting.seconds) : 0;
  let outcome: Outcome = 'timeout';
  let t = 1;
  for (; t <= limit; t++) {
    // Viruses that come out of hiding may have copied themselves inside a cell.
    if (family.hiding) {
      for (const e of alive()) {
        if (e.data.role !== 'basic' || !e.hiding || (t + e.hiding.offset) % e.hiding.cycle !== 0)
          continue;
        if (alive().length < maxCount && rng.chance(family.hiding.copyChance)) {
          const copy = addEnemy(e.data, t, null, e.hiding.offset);
          events.push({ t, kind: 'spawn', a: copy.index, b: e.index });
        }
      }
    }
    // Bacteria above the threshold split into two.
    if (family.splitting && t % splitTicks === 0) {
      for (const e of alive()) {
        if (e.data.role !== 'basic' || e.hp <= family.splitting.above * e.maxHp) continue;
        if (alive().length >= maxCount) break;
        const copy = addEnemy(e.data, t, e.hp, null);
        events.push({ t, kind: 'spawn', a: copy.index, b: e.index });
      }
    }

    for (const d of squad) {
      if (d.hp <= 0 || d.next > t) continue;
      d.next += d.interval;
      const tolerance = d.fighter.tolerance + (d.iso.toleranceOffset ?? 0);
      const pSelf = friendlyFireChance(tolerance, data);
      if (pSelf > 0 && rng.chance(pSelf)) {
        friendlyHits += 1;
        events.push({ t, kind: 'self', a: d.index });
        continue;
      }
      const targets = alive()
        .filter((e) => exposed(e, t))
        .sort((x, y) => x.hp - y.hp || x.index - y.index)
        .slice(0, d.iso.targets);
      for (const e of targets) {
        if (e.hp <= 0) continue;
        const dmg = damageOf(d, e, t);
        wound(d, e, dmg, t, 'hit');
        const s = b.specials;
        if (
          e.hp > 0 &&
          rng.chance(specialChance(d.fighter.neutralization, s.neutralization.reference))
        ) {
          if (e.data.role === 'boss') {
            wound(d, e, s.neutralization.bossDamage * e.maxHp, t, 'neutralize');
          } else {
            wound(d, e, e.hp, t, 'neutralize');
          }
        }
        if (e.hp > 0 && rng.chance(specialChance(d.fighter.tagging, s.tagging.reference))) {
          e.taggedUntil = t + ticks(s.tagging.seconds);
          events.push({ t, kind: 'tag', a: d.index, b: e.index });
        }
        if (rng.chance(specialChance(d.fighter.complement, s.complement.reference))) {
          for (const other of alive()) {
            if (other !== e && exposed(other, t))
              wound(d, other, dmg * s.complement.share, t, 'splash');
          }
        }
      }
    }

    for (const e of enemies) {
      if (e.hp <= 0 || e.next > t || !exposed(e, t)) continue;
      e.next += e.interval;
      const standing = squad.filter((d) => d.hp > 0);
      if (standing.length === 0) break;
      const hit = family.hitsAll
        ? standing
        : [standing.reduce((best, d) => (d.hp > best.hp ? d : best))];
      for (const d of hit) {
        d.hp = Math.max(0, d.hp - e.data.damage);
        events.push({ t, kind: 'attack', a: e.index, b: d.index, amount: e.data.damage, hp: d.hp });
        if (d.hp <= 0) events.push({ t, kind: 'exhausted', a: d.index });
      }
    }

    if (alive().length === 0) {
      outcome = 'victory';
      break;
    }
    if (squad.every((d) => d.hp <= 0)) {
      outcome = 'defeat';
      break;
    }
  }

  return {
    outcome,
    ticks: Math.min(t, limit),
    units,
    events,
    exhausted: squad.filter((d) => d.hp <= 0).map((d) => d.fighter.id),
    friendlyHits,
    damageByProfile,
  };
}
