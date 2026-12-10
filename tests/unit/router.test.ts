// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { DEFAULT_SCREEN, hrefFor, screenFromHash, SCREENS } from '../../src/ui/router';

describe('screenFromHash', () => {
  it('maps known hashes to screens', () => {
    expect(screenFromHash('#/credits')).toBe('credits');
    expect(screenFromHash('#credits')).toBe('credits');
    expect(screenFromHash('#/hive')).toBe('hive');
  });

  it('falls back to the default screen', () => {
    expect(screenFromHash('')).toBe(DEFAULT_SCREEN);
    expect(screenFromHash('#/nowhere')).toBe(DEFAULT_SCREEN);
  });

  it('round-trips with hrefFor', () => {
    for (const screen of SCREENS) {
      expect(screenFromHash(hrefFor(screen))).toBe(screen);
    }
  });
});
