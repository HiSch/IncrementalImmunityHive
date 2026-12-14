// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/core/state';
import { play, snapshot } from '../../sim/player';
import { DATA } from './helpers';

/**
 * Short balancing check (the full report is `npm run sim`). GDD pacing target:
 * the Act 1 boss needs defenders with AFF around 30 after 1.5–2.5 h of active
 * play, so an attentive player's breeding pair should be in that range at 2 h.
 */
describe('pacing', () => {
  it.each([1, 2, 3])('reaches AFF 20–45 after 2 hours of greedy play (seed %i)', (seed) => {
    const end = play(createGame(seed, DATA), DATA, { seconds: 2 * 3600, strategy: 'affinity' });
    const s = snapshot(end, DATA);
    expect(s.pairAFF).toBeGreaterThan(20);
    expect(s.pairAFF).toBeLessThan(45);
    expect(s.members).toBeGreaterThan(10);
  });
});
