// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import en from '../../data/i18n/en.json';
import { play } from '../../sim/player';
import { applyCommand } from '../../src/core/commands';
import { DataError, HARMONY_STATES, parseGameData, SPEAKERS } from '../../src/core/data';
import { createGame, type GameState } from '../../src/core/state';
import { currentGoal, goalProgress, isGoalDone, storySystem } from '../../src/core/story';
import { advance } from '../../src/core/tick';
import { maraKey } from '../../src/ui/mara';
import { DATA, rawData, withProgress } from './helpers';

const messages = en as Record<string, string>;
const ids = (state: GameState) => state.story.log.map((e) => e.id);

function withStats(state: GameState, stats: Partial<GameState['stats']>): GameState {
  return { ...state, stats: { ...state.stats, ...stats } };
}

describe('story texts', () => {
  it('has a title and every line of each scene', () => {
    for (const event of DATA.story.events) {
      expect(messages[`story.${event.id}.title`], event.id).toBeTruthy();
      event.lines.forEach((_, i) =>
        expect(messages[`story.${event.id}.${i + 1}`], `${event.id} line ${i + 1}`).toBeTruthy(),
      );
      // No text is left over after the last line.
      expect(messages[`story.${event.id}.${event.lines.length + 1}`]).toBeUndefined();
    }
    for (const s of SPEAKERS.filter((x) => x !== 'narrator'))
      expect(messages[`speaker.${s}`], s).toBeTruthy();
  });

  it('has a title and instructions for each goal and a text for each state of Mara', () => {
    for (const goal of DATA.story.goals) {
      expect(messages[`goal.${goal.id}.title`], goal.id).toBeTruthy();
      expect(messages[`goal.${goal.id}.how`], goal.id).toBeTruthy();
    }
    for (const id of HARMONY_STATES.filter((x) => x !== 'balanced'))
      expect(messages[`mara.${id}`], id).toBeTruthy();
  });
});

describe('story events', () => {
  it('opens with the prologue, once', () => {
    const state = advance(createGame(1, DATA), 100, DATA);
    expect(ids(state)).toEqual(['prologue']);
    expect(DATA.story.events[0]!.opens).toBe(true);
  });

  it('fires an event when its condition holds and keeps the order', () => {
    let state = storySystem(createGame(1, DATA), DATA);
    state = storySystem(withStats(state, { born: 1 }), DATA);
    expect(ids(state)).toEqual(['prologue', 'firstOffspring']);
    expect(storySystem(state, DATA)).toBe(state);
  });

  it('lets an event set flags that trigger another one', () => {
    const state = storySystem(withProgress(createGame(1, DATA)), DATA);
    expect(state.story.flags.act1Complete).toBe(true);
    expect(ids(state)).toContain('farSignal');
  });

  it('needs every condition: the quiet returns only after unrest', () => {
    let state = storySystem(createGame(1, DATA), DATA);
    expect(ids(state)).not.toContain('quietAgain');
    const harmony = (value: number) => ({ ...state, story: { ...state.story, harmony: value } });
    state = storySystem(harmony(50), DATA);
    expect(ids(state)).toContain('restlessClones');
    state = storySystem(harmony(62), DATA);
    expect(ids(state)).not.toContain('quietAgain');
    state = storySystem(harmony(66), DATA);
    expect(ids(state)).toContain('quietAgain');
  });

  it('counts read scenes and never goes back', () => {
    const state = storySystem(withStats(createGame(1, DATA), { born: 1 }), DATA);
    const read = (s: GameState, count: number) =>
      applyCommand(s, { type: 'readStory', count }, DATA).state;
    expect(read(state, 1).story.read).toBe(1);
    expect(read(state, 99).story.read).toBe(2);
    expect(read(read(state, 2), 1).story.read).toBe(2);
  });

  it('rejects unknown flags, buildings, stats and waves in the data', () => {
    const broken = (when: unknown) => {
      const raw = rawData();
      raw.story.events[0]!.when = [when];
      return () => parseGameData(raw);
    };
    expect(broken({ type: 'flag', flag: 'nope' })).toThrow(/unknown flag/);
    expect(broken({ type: 'building', building: 'nope', min: 1 })).toThrow(/unknown building/);
    expect(broken({ type: 'stat', stat: 'nope', min: 1 })).toThrow(DataError);
    expect(broken({ type: 'cleared', region: 'airways', wave: 99 })).toThrow(/wave/);
    expect(broken({ type: 'flag', flag: 'unrest', min: 1 })).toThrow(/unknown property/);
  });
});

describe('tutorial goals', () => {
  it('starts with the first offspring and moves on when a goal is reached', () => {
    let state = storySystem(createGame(1, DATA), DATA);
    expect(currentGoal(state, DATA)?.id).toBe('offspring');
    state = storySystem(withStats(state, { born: 1 }), DATA);
    expect(currentGoal(state, DATA)?.id).toBe('promote');
    state = storySystem(withStats(state, { promoted: 1 }), DATA);
    const goal = currentGoal(state, DATA)!;
    expect(goal.id).toBe('producers');
    expect(goalProgress(state, goal)).toEqual({ value: 0, target: 2 });
  });

  it('does not send experienced players back to the start', () => {
    let state = withStats(withProgress(createGame(1, DATA), 'airways', 15), {
      born: 50,
      promoted: 9,
      primed: 1,
    });
    const buildings = { ...state.colony.buildings, nutrientDucts: 3 };
    state = storySystem({ ...state, colony: { ...state.colony, buildings } }, DATA);
    expect(currentGoal(state, DATA)?.id).toBe('screening');
  });

  it('can be finished by playing: every goal is reached within 3.5 hours', () => {
    const state = play(createGame(1, DATA), DATA, { seconds: 3.5 * 3600, strategy: 'balanced' });
    for (const goal of DATA.story.goals) expect(isGoalDone(state, goal), goal.id).toBe(true);
    expect(currentGoal(state, DATA)).toBeNull();
  });
});

describe("Mara's condition", () => {
  it('follows the act, then harmony and Soma Integrity', () => {
    const state = createGame(1, DATA);
    const key = (s: GameState) => maraKey(s, DATA);
    expect(key(state)).toBe('mara.start');
    expect(key(withProgress(state, 'airways', 3))).toBe('mara.harbour');
    expect(key({ ...state, soma: 30 })).toBe('mara.weak');
    expect(key({ ...state, story: { ...state.story, harmony: 30 } })).toBe('mara.flare');
    expect(key({ ...state, story: { ...state.story, restUntil: 50 } })).toBe('mara.resting');
    for (const k of ['start', 'sniffles', 'harbour', 'feverish', 'atSea', 'weak', 'resting'])
      expect(messages[`mara.${k}`], k).toBeTruthy();
  });
});
