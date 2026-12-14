// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Player commands. Every command is a plain serialisable object, so a session
 * can be replayed from a seed and a list of commands.
 */

import {
  buildingById,
  canAfford,
  freeSlots,
  isMaxLevel,
  lifespanTicks,
  upgradeCost,
} from './colony';
import type { GameData, ResourceId } from './data';
import type { Antibody, Blueprint, GameState, Role } from './state';

export type Command =
  /** Replace Vela (B cell) or Thal (T cell) with an offspring of the same lineage. */
  | { readonly type: 'promote'; readonly cellId: string }
  /** Break an offspring down into amino acids. */
  | { readonly type: 'recycle'; readonly cellId: string }
  /** Move an offspring from the Selection Chamber into a free colony slot. */
  | { readonly type: 'assign'; readonly cellId: string; readonly role: Role }
  /** Send a colony cell away before its lifespan ends; returns some amino acids. */
  | { readonly type: 'release'; readonly cellId: string }
  /** Buy the next level of a chamber. */
  | { readonly type: 'upgrade'; readonly buildingId: string }
  /** Keep a blueprint in the Archive (or let it be replaced again). */
  | { readonly type: 'pinBlueprint'; readonly cellId: string; readonly pinned: boolean };

export type CommandError =
  'unknownCell' | 'noFreeSlot' | 'unknownBuilding' | 'maxLevel' | 'cannotAfford';

export type CommandResult =
  | { readonly ok: true; readonly state: GameState }
  | { readonly ok: false; readonly state: GameState; readonly error: CommandError };

function takeFromChamber(state: GameState, cellId: string) {
  const index = state.breeding.chamber.findIndex((c) => c.id === cellId);
  if (index < 0) return null;
  const chamber = state.breeding.chamber.filter((_, i) => i !== index);
  return { cell: state.breeding.chamber[index]!, chamber };
}

/**
 * Puts a replaced parent into the Archive, newest first. Unpinned blueprints
 * make room for newer ones; when every slot is pinned the parent is not kept.
 */
function archive(state: GameState, cell: Antibody, data: GameData): readonly Blueprint[] {
  const slots = data.colony.archiveSlots;
  const blueprints = [
    { cell, pinned: false, archivedTick: state.tick },
    ...state.archive.blueprints,
  ];
  // The new blueprint is unpinned, so there is always one to drop.
  for (let i = blueprints.length - 1; i >= 0 && blueprints.length > slots; i--) {
    if (!blueprints[i]!.pinned) blueprints.splice(i, 1);
  }
  return blueprints;
}

function fail(state: GameState, error: CommandError): CommandResult {
  return { ok: false, state, error };
}

export function applyCommand(state: GameState, command: Command, data: GameData): CommandResult {
  switch (command.type) {
    case 'promote': {
      const found = takeFromChamber(state, command.cellId);
      if (!found) return fail(state, 'unknownCell');
      const { cell, chamber } = found;
      const replaced = state.breeding.pair[cell.lineage];
      return {
        ok: true,
        state: {
          ...state,
          breeding: {
            ...state.breeding,
            chamber,
            pair: { ...state.breeding.pair, [cell.lineage]: cell },
          },
          archive: { ...state.archive, blueprints: archive(state, replaced, data) },
          stats: { ...state.stats, promoted: state.stats.promoted + 1 },
        },
      };
    }
    case 'recycle': {
      const found = takeFromChamber(state, command.cellId);
      if (!found) return fail(state, 'unknownCell');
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
    case 'assign': {
      const found = takeFromChamber(state, command.cellId);
      if (!found) return fail(state, 'unknownCell');
      if (freeSlots(state, data, command.role) <= 0) return fail(state, 'noFreeSlot');
      const member = {
        cell: found.cell,
        role: command.role,
        assignedTick: state.tick,
        retiresTick: state.tick + lifespanTicks(found.cell, data),
        work: 0,
      };
      return {
        ok: true,
        state: {
          ...state,
          breeding: { ...state.breeding, chamber: found.chamber },
          colony: { ...state.colony, members: [...state.colony.members, member] },
          stats: { ...state.stats, assigned: state.stats.assigned + 1 },
        },
      };
    }
    case 'release': {
      const members = state.colony.members.filter((m) => m.cell.id !== command.cellId);
      if (members.length === state.colony.members.length) return fail(state, 'unknownCell');
      return {
        ok: true,
        state: {
          ...state,
          colony: { ...state.colony, members },
          resources: {
            ...state.resources,
            aminoAcids: state.resources.aminoAcids + data.colony.releaseAminoAcids,
          },
        },
      };
    }
    case 'upgrade': {
      const b = buildingById(data, command.buildingId);
      if (!b) return fail(state, 'unknownBuilding');
      if (isMaxLevel(state, b)) return fail(state, 'maxLevel');
      const cost = upgradeCost(state, b);
      if (!canAfford(state.resources, cost)) return fail(state, 'cannotAfford');
      const resources = { ...state.resources };
      for (const [resource, amount] of Object.entries(cost) as [ResourceId, number][]) {
        resources[resource] -= amount;
      }
      return {
        ok: true,
        state: {
          ...state,
          resources,
          colony: {
            ...state.colony,
            buildings: {
              ...state.colony.buildings,
              [b.id]: (state.colony.buildings[b.id] ?? 0) + 1,
            },
          },
        },
      };
    }
    case 'pinBlueprint': {
      const index = state.archive.blueprints.findIndex((b) => b.cell.id === command.cellId);
      if (index < 0) return fail(state, 'unknownCell');
      const blueprints = state.archive.blueprints.map((b, i) =>
        i === index ? { ...b, pinned: command.pinned } : b,
      );
      return { ok: true, state: { ...state, archive: { ...state.archive, blueprints } } };
    }
  }
}
