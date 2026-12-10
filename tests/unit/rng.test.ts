// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { Rng, seedState } from '../../src/core/rng';

describe('Rng (xoshiro128**)', () => {
  it('matches the reference algorithm output', () => {
    // Values from the public-domain reference C code, started from state [1, 2, 3, 4].
    const rng = new Rng([1, 2, 3, 4]);
    expect([1, 2, 3, 4, 5].map(() => rng.nextUint32())).toEqual([
      11520, 0, 5927040, 70819200, 2031721883,
    ]);
  });

  it('is deterministic for the same seed', () => {
    const a = Rng.fromSeed(42);
    const b = Rng.fromSeed(42);
    const seqA = Array.from({ length: 100 }, () => a.nextUint32());
    const seqB = Array.from({ length: 100 }, () => b.nextUint32());
    expect(seqA).toEqual(seqB);
    expect(Rng.fromSeed(43).nextUint32()).not.toBe(seqA[0]);
  });

  it('continues exactly from a saved state', () => {
    const rng = Rng.fromSeed(7);
    for (let i = 0; i < 10; i++) rng.nextUint32();
    const copy = new Rng(rng.state());
    expect(copy.nextUint32()).toBe(rng.nextUint32());
  });

  it('never seeds the all-zero state', () => {
    for (const seed of [0, 1, 0xffffffff]) {
      expect(seedState(seed).some((v) => v !== 0)).toBe(true);
    }
  });

  it('keeps floats, ranges and integers inside their bounds', () => {
    const rng = Rng.fromSeed(1);
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < 4000; i++) {
      const f = rng.float();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      const u = rng.uniform(-6, 3);
      expect(u).toBeGreaterThanOrEqual(-6);
      expect(u).toBeLessThan(3);
      counts[rng.int(4)]! += 1;
    }
    for (const c of counts) expect(c).toBeGreaterThan(850);
  });
});
