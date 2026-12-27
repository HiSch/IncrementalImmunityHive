// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Colony and economy (GDD: "Colony roles", "Resources and economy"):
 * role slots from buildings, trait-based output, upgrade costs and ageing.
 * Pure functions; `dt` is the number of ticks a step covers, so the same
 * code runs tick by tick and in the coarse offline projection.
 */

import { traitsOf } from './breeding';
import type { Amounts, BuildingData, GameData, ResourceId, SlotKind } from './data';
import { harmonyState } from './tolerance';
import type { Antibody, GameState, Member, MemoryCell, Resources, Role } from './state';

export function building(data: GameData, slot: SlotKind): BuildingData {
  return data.colony.buildings.find((b) => b.slot === slot)!;
}

export function buildingById(data: GameData, id: string): BuildingData | undefined {
  return data.colony.buildings.find((b) => b.id === id);
}

export function buildingLevel(state: GameState, id: string): number {
  return state.colony.buildings[id] ?? 0;
}

/** Slots of one kind: the building's start value plus one per level. */
export function slotCount(state: GameState, data: GameData, slot: SlotKind): number {
  const b = building(data, slot);
  return b.start + buildingLevel(state, b.id);
}

export function membersIn(state: GameState, role: Role): readonly Member[] {
  return state.colony.members.filter((m) => m.role === role);
}

export function freeSlots(state: GameState, data: GameData, role: Role): number {
  return Math.max(0, slotCount(state, data, role) - membersIn(state, role).length);
}

/** True when the building has reached its maximum number of slots. */
export function isMaxLevel(state: GameState, b: BuildingData): boolean {
  return b.max !== undefined && b.start + buildingLevel(state, b.id) >= b.max;
}

/** Cost of the next level: base × factor^level, rounded up to whole units. */
export function upgradeCost(state: GameState, b: BuildingData): Amounts {
  const level = buildingLevel(state, b.id);
  const cost: Partial<Record<ResourceId, number>> = {};
  for (const [resource, base] of Object.entries(b.cost) as [ResourceId, number][]) {
    cost[resource] = Math.ceil(base * b.factor ** level);
  }
  return cost;
}

export function canAfford(resources: Resources, cost: Amounts): boolean {
  return (Object.entries(cost) as [ResourceId, number][]).every(
    ([resource, amount]) => resources[resource] >= amount,
  );
}

function numericTrait(cell: Antibody, data: GameData, id: string): number {
  return Math.max(0, traitsOf(cell, data)[id] as number);
}

/** Producer output per second: baseRate × (1 + trait / reference)^exponent. */
export function producerRate(cell: Antibody, data: GameData): number {
  const p = data.colony.producer;
  return p.baseRate * (1 + numericTrait(cell, data, p.trait) / p.reference) ** p.exponent;
}

/** Seconds per supplier conversion: baseSeconds × reference / (reference + trait). */
export function supplierSeconds(cell: Antibody, data: GameData): number {
  const s = data.colony.supplier;
  return (s.baseSeconds * s.reference) / (s.reference + numericTrait(cell, data, s.trait));
}

export function supplierTicks(cell: Antibody, data: GameData): number {
  return Math.max(1, Math.round(supplierSeconds(cell, data) * data.breeding.tickRate));
}

/** Service time of an assigned cell in ticks (lifespan trait × secondsPerUnit). */
export function lifespanTicks(cell: Antibody, data: GameData): number {
  const l = data.colony.lifespan;
  return Math.max(
    1,
    Math.round(numericTrait(cell, data, l.trait) * l.secondsPerUnit * data.breeding.tickRate),
  );
}

/** Resource change per second of the whole colony at full supply; for display. */
export function colonyRates(state: GameState, data: GameData): Record<ResourceId, number> {
  const rates: Record<ResourceId, number> = { aminoAcids: 0, cytokines: 0 };
  const { producer, supplier } = data.colony;
  const { producerFactor } = harmonyState(state, data);
  for (const m of state.colony.members) {
    if (m.role === 'producer') {
      rates[producer.resource] += producerRate(m.cell, data) * producerFactor;
    }
    if (m.role === 'supplier') {
      const perSecond = 1 / supplierSeconds(m.cell, data);
      rates[supplier.input.resource] -= perSecond * supplier.input.amount;
      rates[supplier.output.resource] += perSecond * supplier.output.amount;
    }
  }
  return rates;
}

/**
 * Advances the colony by `dt` ticks: producers add resources, suppliers convert
 * them while their input lasts, and cells whose lifespan ends retire. A cell
 * that retires inside the step works only until its retirement tick.
 */
export function colonySystem(state: GameState, data: GameData, dt: number): GameState {
  const { members } = state.colony;
  if (members.length === 0) return state;
  const { producer, supplier } = data.colony;
  const end = state.tick + dt;
  const resources: Record<ResourceId, number> = { ...state.resources };
  const kept: Member[] = [];
  const memory: MemoryCell[] = [...state.colony.memory];
  const veteran = data.battle.memory;
  const { producerFactor } = harmonyState(state, data);
  let retired = 0;

  // Producers first, so suppliers can use what was produced in the same step.
  for (const m of members) {
    if (m.role !== 'producer') continue;
    const worked = Math.max(0, Math.min(dt, m.retiresTick - state.tick));
    resources[producer.resource] +=
      (producerRate(m.cell, data) * producerFactor * worked) / data.breeding.tickRate;
  }

  for (const m of members) {
    let next = m;
    if (m.role === 'supplier') {
      const worked = Math.max(0, Math.min(dt, m.retiresTick - state.tick));
      const interval = supplierTicks(m.cell, data);
      const work = Math.min(m.work, interval) + worked;
      const due = Math.floor(work / interval);
      const possible = Math.min(
        due,
        Math.floor(resources[supplier.input.resource] / supplier.input.amount),
      );
      resources[supplier.input.resource] -= possible * supplier.input.amount;
      resources[supplier.output.resource] += possible * supplier.output.amount;
      // Without input the supplier waits with one conversion ready.
      next = { ...m, work: Math.min(work - possible * interval, interval) };
    }
    if (m.retiresTick <= end) {
      retired += 1;
      // Veteran defenders live on as memory cells.
      if (m.role === 'defender' && m.wins >= veteran.winsNeeded && memory.length < veteran.max) {
        memory.push({ id: m.cell.id, families: m.fought, retiredTick: m.retiresTick });
      }
    } else {
      kept.push(next);
    }
  }

  return {
    ...state,
    resources,
    colony: {
      ...state.colony,
      members: kept,
      memory: memory.length === state.colony.memory.length ? state.colony.memory : memory,
    },
    stats: retired ? { ...state.stats, retired: state.stats.retired + retired } : state.stats,
  };
}
