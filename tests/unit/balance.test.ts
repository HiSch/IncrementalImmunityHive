// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { createGame, type GameState } from '../../src/core/state';
import { play, snapshot, type Snapshot, type StrategyId } from '../../sim/player';
import { DATA } from './helpers';

/**
 * Short balancing checks (the full report is `npm run sim`). GDD pacing
 * targets: the Act 1 boss (Airways wave 15) after 1.5–2.5 h of active play,
 * with defenders around AFF 30.
 */
function playFor(seed: number, hours: number, strategy: StrategyId) {
  const seen: Snapshot[] = [];
  let bossMinute: number | undefined;
  const end: GameState = play(createGame(seed, DATA), DATA, {
    seconds: hours * 3600,
    strategy,
    lookSeconds: 5,
    observe: (state) => {
      const s = snapshot(state, DATA);
      seen.push(s);
      if (bossMinute === undefined && (state.battle.regions.airways?.cleared ?? 0) >= 15)
        bossMinute = s.seconds / 60;
    },
  });
  return { end: snapshot(end, DATA), seen, bossMinute };
}

describe('pacing', () => {
  it.each([1, 2, 3])('reaches AFF 18–45 after 2 hours of greedy play (seed %i)', (seed) => {
    const { end } = playFor(seed, 2, 'affinity');
    expect(end.pairAFF).toBeGreaterThan(18);
    expect(end.pairAFF).toBeLessThan(45);
    expect(end.members).toBeGreaterThan(10);
  });

  it.each([1, 2])('beats the Airways boss after 1–3 hours, not minutes (seed %i)', (seed) => {
    const { bossMinute } = playFor(seed, 3, 'balanced');
    expect(bossMinute).toBeDefined();
    expect(bossMinute!).toBeGreaterThan(60);
    expect(bossMinute!).toBeLessThan(180);
  });

  it('keeps self-tolerance above the friendly-fire line for 2 hours of greedy play', () => {
    // M3 balancing: greedy play drove tolerance to 0 within 2–3 hours.
    for (const strategy of ['affinity', 'balanced'] as const) {
      const { end } = playFor(4, 2, strategy);
      expect(end.pairTOL, strategy).toBeGreaterThan(35);
    }
  });

  it('brings the first symptoms of low harmony only late in act 1', () => {
    const { seen } = playFor(4, 2, 'balanced');
    const early = seen.filter((s) => s.seconds <= 90 * 60);
    expect(Math.min(...early.map((s) => s.harmony))).toBeGreaterThan(60);
    expect(Math.max(...seen.map((s) => s.collapses))).toBe(0);
  });

  it('lets a player who heeds the Screening Station avoid friendly fire', () => {
    // Reckless play drives tolerance to 0 after about 4 hours; the bands are the way out.
    const careful = playFor(2, 4, 'careful').end;
    const reckless = playFor(2, 4, 'balanced').end;
    expect(careful.pairTOL).toBeGreaterThan(35);
    expect(reckless.pairTOL).toBeLessThan(20);
    expect(careful.friendlyFire).toBeLessThan(reckless.friendlyFire / 10);
    expect(careful.defected).toBe(0);
  });

  it('rewards careful breeding with more waves than reckless breeding', () => {
    // M6 balancing: before, reckless players cleared about twice as many waves after act 1.
    const waves = (strategy: StrategyId) =>
      [1, 3, 5].reduce((sum, seed) => sum + playFor(seed, 6, strategy).end.cleared, 0);
    expect(waves('careful')).toBeGreaterThan(waves('balanced'));
  }, 60_000);

  it('gives amino acids something to buy instead of piling up', () => {
    // M3 balancing: AA piled up after about 2 hours. Here the stock stays
    // within a few upgrades' worth at every look after the first hour.
    const { seen } = playFor(5, 3, 'balanced');
    const later = seen.filter((s) => s.seconds >= 3600);
    const piled = later.filter((s) => s.aaPerUpgrade > 5).length;
    expect(piled / later.length).toBeLessThan(0.1);
  });

  it('lets Proliferation speed breeding up by less than half', () => {
    // M3 balancing: PRO-heavy selection made breeding 2.6× faster.
    const { end } = playFor(6, 3, 'balanced');
    expect(end.pairPRO).toBeGreaterThan(15);
    expect(end.breedSeconds).toBeGreaterThan(21 / 1.5);
  });
});
