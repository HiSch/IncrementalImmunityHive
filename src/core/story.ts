// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Story (GDD: "Hidden tolerance", "Story hooks"; Technical Concept: story
 * system): events and tutorial goals from data/story.json. An event fires once,
 * when all its conditions hold, sets its flags and joins the story log. Goals
 * are worked through in order and are kept as flags too.
 */

import { regionProgress } from './battle';
import { membersIn } from './colony';
import type { Condition, GameData, GoalData } from './data';
import type { GameState, StoryEntry } from './state';

const goalFlag = (id: string) => `goal.${id}`;

export interface Progress {
  readonly value: number;
  readonly target: number;
}

/** How far a countable condition is; null for flags and harmony. */
function progressOf(c: Condition, state: GameState): Progress | null {
  switch (c.type) {
    case 'stat':
      return { value: state.stats[c.stat], target: c.min };
    case 'cleared':
      return { value: regionProgress(state, c.region).cleared, target: c.wave };
    case 'role':
      return { value: membersIn(state, c.role).length, target: c.min };
    case 'building':
      return { value: state.colony.buildings[c.building] ?? 0, target: c.min };
    case 'memoryCells':
      return { value: state.colony.memory.length, target: c.min };
    default:
      return null;
  }
}

export function holds(c: Condition, state: GameState): boolean {
  switch (c.type) {
    case 'flag':
      return state.story.flags[c.flag] === true;
    case 'harmonyBelow':
      return state.story.harmony < c.value;
    case 'harmonyAtLeast':
      return state.story.harmony >= c.value;
    default: {
      const { value, target } = progressOf(c, state)!;
      return value >= target;
    }
  }
}

export function isGoalDone(state: GameState, goal: GoalData): boolean {
  return state.story.flags[goalFlag(goal.id)] === true;
}

/** The first goal the player has not reached yet. */
export function currentGoal(state: GameState, data: GameData): GoalData | null {
  return data.story.goals.find((g) => !isGoalDone(state, g)) ?? null;
}

/** Progress of the goal's first open condition. */
export function goalProgress(state: GameState, goal: GoalData): Progress | null {
  const open = goal.done.find((c) => !holds(c, state));
  return open ? progressOf(open, state) : null;
}

function reached(state: GameState, goal: GoalData): boolean {
  const { skip } = goal;
  if (skip && regionProgress(state, skip.region).cleared >= skip.wave) return true;
  return goal.done.every((c) => holds(c, state));
}

/** Fires every event whose conditions hold and ticks off reached goals. */
export function storySystem(state: GameState, data: GameData): GameState {
  let next = state;
  for (const event of data.story.events) {
    if (next.story.flags[event.id] || !event.when.every((c) => holds(c, next))) continue;
    const flags: Record<string, true> = { ...next.story.flags, [event.id]: true };
    for (const flag of event.sets) flags[flag] = true;
    const entry: StoryEntry = { id: event.id, tick: next.tick };
    next = { ...next, story: { ...next.story, flags, log: [...next.story.log, entry] } };
  }
  for (;;) {
    const goal = currentGoal(next, data);
    if (!goal || !reached(next, goal)) return next;
    const flags = { ...next.story.flags, [goalFlag(goal.id)]: true as const };
    next = { ...next, story: { ...next.story, flags } };
  }
}
