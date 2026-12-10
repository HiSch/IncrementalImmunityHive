// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AUTHOR_NAME, AUTHOR_URL, SOURCE_URL } from '../../src/app/links';

describe('required attribution (AGPLv3 §7(b) and §13)', () => {
  it('names HiSch and links the profile and the source code', () => {
    expect(AUTHOR_NAME).toBe('HiSch');
    expect(AUTHOR_URL).toBe('https://github.com/HiSch');
    expect(SOURCE_URL).toBe('https://github.com/HiSch/IncrementalImmunityHive');
  });

  it('matches the wording of the additional term', () => {
    const terms = readFileSync(
      new URL('../../LICENSE-ADDITIONAL-TERMS.md', import.meta.url),
      'utf8',
    );
    expect(terms).toContain(`Incremental Immunity Hive by ${AUTHOR_NAME}`);
    expect(terms).toContain(AUTHOR_URL);
  });
});
