// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Seeded pseudo-random number generator for the game core.
 *
 * Own TypeScript implementation of the xoshiro128** algorithm.
 *   Algorithm: xoshiro128** 1.1 by David Blackman and Sebastiano Vigna (2018),
 *   https://prng.di.unimi.it/ – reference C code dedicated to the public domain
 *   (CC0-1.0). Listed in THIRD_PARTY_NOTICES.md.
 * Seeding mixes the seed with the 32-bit finaliser of MurmurHash3
 *   by Austin Appleby, https://github.com/aappleby/smhasher – public domain.
 *   Listed in THIRD_PARTY_NOTICES.md.
 *
 * The whole generator state is four unsigned 32-bit numbers, so it can be
 * saved in the game state and restored exactly.
 */

export type RngState = readonly [number, number, number, number];

function rotl(x: number, k: number): number {
  return ((x << k) | (x >>> (32 - k))) >>> 0;
}

function fmix32(input: number): number {
  let h = input >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** Derives a full generator state from a 32-bit seed. Never returns the all-zero state. */
export function seedState(seed: number): RngState {
  const s: number[] = [];
  for (let i = 0; i < 4; i++) {
    s.push(fmix32((seed >>> 0) + Math.imul(i + 1, 0x9e3779b9)));
  }
  if ((s[0]! | s[1]! | s[2]! | s[3]!) === 0) s[0] = 1;
  return [s[0]!, s[1]!, s[2]!, s[3]!];
}

export class Rng {
  private s0: number;
  private s1: number;
  private s2: number;
  private s3: number;

  constructor(state: RngState) {
    [this.s0, this.s1, this.s2, this.s3] = state;
  }

  static fromSeed(seed: number): Rng {
    return new Rng(seedState(seed));
  }

  /** Current state, to be stored back into the game state. */
  state(): RngState {
    return [this.s0, this.s1, this.s2, this.s3];
  }

  /** Next unsigned 32-bit integer. */
  nextUint32(): number {
    const result = Math.imul(rotl(Math.imul(this.s1, 5) >>> 0, 7), 9) >>> 0;
    const t = (this.s1 << 9) >>> 0;
    this.s2 = (this.s2 ^ this.s0) >>> 0;
    this.s3 = (this.s3 ^ this.s1) >>> 0;
    this.s1 = (this.s1 ^ this.s2) >>> 0;
    this.s0 = (this.s0 ^ this.s3) >>> 0;
    this.s2 = (this.s2 ^ t) >>> 0;
    this.s3 = rotl(this.s3, 11);
    return result;
  }

  /** Uniform float in [0, 1). */
  float(): number {
    return this.nextUint32() / 0x1_0000_0000;
  }

  /** Uniform float in [min, max): the GDD's U(min, max). */
  uniform(min: number, max: number): number {
    return min + (max - min) * this.float();
  }

  /** Uniform integer in [0, n). */
  int(n: number): number {
    return Math.floor(this.float() * n);
  }

  /** True with probability p. */
  chance(p: number): boolean {
    return this.float() < p;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('Cannot pick from an empty list');
    return items[this.int(items.length)]!;
  }
}
