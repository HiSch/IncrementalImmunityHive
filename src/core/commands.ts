// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Player commands. Every command is a plain serialisable object, so a session
 * can be replayed from a seed and a list of commands.
 */

import { highestWave, isotypeById, isUnlocked, regionById, regionProgress } from './battle';
import {
  buildingById,
  canAfford,
  freeSlots,
  isMaxLevel,
  lifespanTicks,
  membersIn,
  upgradeCost,
} from './colony';
import type { GameData, ResourceId } from './data';
import { fightWave } from './engagement';
import { Rng } from './rng';
import type { Antibody, Blueprint, GameState, Member, Role } from './state';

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
  | { readonly type: 'pinBlueprint'; readonly cellId: string; readonly pinned: boolean }
  /** Send the defender squad against wave `wave` of a region. */
  | { readonly type: 'battle'; readonly region: string; readonly wave: number }
  /** Switch a defender to another isotype. */
  | { readonly type: 'setIsotype'; readonly cellId: string; readonly isotype: string }
  /** Spend antigen samples to prime Thal towards a pathogen family. */
  | { readonly type: 'prime'; readonly family: string }
  /** Repeat a cleared wave whenever the squad is ready; null switches auto-battle off. */
  | {
      readonly type: 'autoBattle';
      readonly target: { readonly region: string; readonly wave: number } | null;
    }
  /** Mark the first `count` scenes of the story log as read. */
  | { readonly type: 'readStory'; readonly count: number };

export type CommandError =
  | 'unknownCell'
  | 'noFreeSlot'
  | 'unknownBuilding'
  | 'maxLevel'
  | 'cannotAfford'
  | 'locked'
  | 'unknownRegion'
  | 'unknownWave'
  | 'noSquad'
  | 'recovering'
  | 'unknownIsotype'
  | 'notADefender'
  | 'unknownFamily';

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
      const member: Member = {
        cell: found.cell,
        role: command.role,
        assignedTick: state.tick,
        retiresTick: state.tick + lifespanTicks(found.cell, data),
        work: 0,
        isotype: command.role === 'defender' ? data.battle.isotypes[0]!.id : null,
        wins: 0,
        fought: [],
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
      if (!isUnlocked(state, b.unlock)) return fail(state, 'locked');
      const cost = upgradeCost(state, b);
      if (!canAfford(state.resources, cost)) return fail(state, 'cannotAfford');
      return {
        ok: true,
        state: {
          ...state,
          resources: pay(state, cost),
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
    case 'battle': {
      const region = regionById(data, command.region);
      if (!region) return fail(state, 'unknownRegion');
      if (!isUnlocked(state, region.unlock)) return fail(state, 'locked');
      const { wave } = command;
      if (!Number.isInteger(wave) || wave < 1 || wave > highestWave(state, region))
        return fail(state, 'unknownWave');
      if (state.tick < state.battle.readyTick) return fail(state, 'recovering');
      if (membersIn(state, 'defender').length === 0) return fail(state, 'noSquad');
      const rng = new Rng(state.rngState);
      const next = fightWave(state, region, wave, data, rng);
      return { ok: true, state: { ...next, rngState: rng.state() } };
    }
    case 'autoBattle': {
      const { target } = command;
      if (target) {
        const region = regionById(data, target.region);
        if (!region) return fail(state, 'unknownRegion');
        if (!isUnlocked(state, data.battle.autoBattle.unlock)) return fail(state, 'locked');
        const { cleared } = regionProgress(state, region.id);
        if (!Number.isInteger(target.wave) || target.wave < 1 || target.wave > cleared)
          return fail(state, 'unknownWave');
      }
      const auto = target ? { region: target.region, wave: target.wave } : null;
      return {
        ok: true,
        state: { ...state, battle: { ...state.battle, auto, autoStopped: false } },
      };
    }
    case 'readStory': {
      const read = Math.min(state.story.log.length, Math.max(state.story.read, command.count));
      return { ok: true, state: { ...state, story: { ...state.story, read } } };
    }
    case 'setIsotype': {
      const member = state.colony.members.find((m) => m.cell.id === command.cellId);
      if (!member) return fail(state, 'unknownCell');
      if (member.role !== 'defender') return fail(state, 'notADefender');
      const iso = isotypeById(data, command.isotype);
      if (!iso) return fail(state, 'unknownIsotype');
      if (!isUnlocked(state, iso.unlock)) return fail(state, 'locked');
      if (member.isotype === iso.id) return { ok: true, state };
      if (!canAfford(state.resources, iso.cost)) return fail(state, 'cannotAfford');
      return {
        ok: true,
        state: {
          ...state,
          resources: pay(state, iso.cost),
          colony: {
            ...state.colony,
            members: state.colony.members.map((m) =>
              m === member ? { ...m, isotype: iso.id } : m,
            ),
          },
        },
      };
    }
    case 'prime': {
      const p = data.battle.priming;
      if (!data.pathogens.families.some((f) => f.id === command.family))
        return fail(state, 'unknownFamily');
      if (!isUnlocked(state, p.unlock)) return fail(state, 'locked');
      const have = state.antigens[command.family] ?? 0;
      if (have < p.cost) return fail(state, 'cannotAfford');
      return {
        ok: true,
        state: {
          ...state,
          antigens: { ...state.antigens, [command.family]: have - p.cost },
          breeding: {
            ...state.breeding,
            priming: { family: command.family, left: p.offspring },
          },
          stats: { ...state.stats, primed: state.stats.primed + 1 },
        },
      };
    }
  }
}

function pay(state: GameState, cost: Partial<Record<ResourceId, number>>) {
  const resources = { ...state.resources };
  for (const [resource, amount] of Object.entries(cost) as [ResourceId, number][]) {
    resources[resource] -= amount;
  }
  return resources;
}
