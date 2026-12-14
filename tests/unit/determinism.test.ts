// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { traitsOf } from '../../src/core/breeding';
import { applyCommand, type Command } from '../../src/core/commands';
import type { GameData } from '../../src/core/data';
import { createGame, type GameState } from '../../src/core/state';
import { advance } from '../../src/core/tick';
import { DATA } from './helpers';

/** A simple player: promote offspring whose affinity beats the parent they replace, recycle the rest. */
function greedy(state: GameState, data: GameData): Command[] {
  return state.breeding.chamber.map((cell) => {
    const mine = traitsOf(cell, data).AFF as number;
    const parent = traitsOf(state.breeding.pair[cell.lineage], data).AFF as number;
    return { type: mine > parent ? 'promote' : 'recycle', cellId: cell.id } as Command;
  });
}

/** Plays `seconds` of game time, letting the strategy act every 5 seconds. */
function play(seed: number, seconds: number, data: GameData) {
  let state = createGame(seed, data);
  const log: { tick: number; command: Command }[] = [];
  const step = 5 * data.breeding.tickRate;
  for (let t = 0; t < seconds * data.breeding.tickRate; t += step) {
    state = advance(state, step, data);
    // Commands of one round are decided on the state before the round, like a player looking at the screen.
    const commands = greedy(state, data);
    // Promote at most one cell per lineage per round, so the decision stays sensible.
    const used = new Set<string>();
    for (const command of commands) {
      if (!('cellId' in command)) continue;
      const cell = state.breeding.chamber.find((c) => c.id === command.cellId);
      if (!cell) continue;
      const final: Command =
        command.type === 'promote' && used.has(cell.lineage)
          ? { type: 'recycle', cellId: cell.id }
          : command;
      if (final.type === 'promote') used.add(cell.lineage);
      state = applyCommand(state, final, data).state;
      log.push({ tick: state.tick, command: final });
    }
  }
  return { state, log };
}

describe('determinism', () => {
  it('gives the same final state for the same seed and the same commands', () => {
    const a = play(1234, 600, DATA);
    const b = play(1234, 600, DATA);
    expect(JSON.stringify(a.state)).toBe(JSON.stringify(b.state));
    expect(a.log).toEqual(b.log);
    expect(a.state.stats.born).toBeGreaterThan(20);
  });

  it('replays a recorded command log to the same state', () => {
    const original = play(99, 300, DATA);
    let state = createGame(99, DATA);
    for (const { tick, command } of original.log) {
      state = advance(state, tick - state.tick, DATA);
      state = applyCommand(state, command, DATA).state;
    }
    state = advance(state, original.state.tick - state.tick, DATA);
    expect(state).toEqual(original.state);
  });

  it('differs for a different seed', () => {
    expect(JSON.stringify(play(1, 300, DATA).state)).not.toBe(
      JSON.stringify(play(2, 300, DATA).state),
    );
  });
});

describe('selection', () => {
  it('raises affinity over generations when the player selects for it', () => {
    const founders = createGame(7, DATA);
    const startAff =
      (traitsOf(founders.breeding.pair.B, DATA).AFF as number) +
      (traitsOf(founders.breeding.pair.T, DATA).AFF as number);
    const gains: number[] = [];
    for (const seed of [7, 8, 9, 10, 11]) {
      const { state } = play(seed, 2 * 3600, DATA);
      const aff =
        (traitsOf(state.breeding.pair.B, DATA).AFF as number) +
        (traitsOf(state.breeding.pair.T, DATA).AFF as number);
      gains.push(aff - startAff);
    }
    // Every run improves, and on average clearly.
    for (const gain of gains) expect(gain).toBeGreaterThan(0);
    expect(gains.reduce((a, b) => a + b, 0) / gains.length).toBeGreaterThan(2);
  });
});
