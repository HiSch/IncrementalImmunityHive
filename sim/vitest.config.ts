// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { defineConfig } from 'vitest/config';

/** Runs the balancing simulation (`npm run sim`), separate from the unit tests. */
export default defineConfig({
  test: {
    include: ['sim/**/*.sim.ts'],
    environment: 'node',
    testTimeout: 30 * 60 * 1000,
  },
});
