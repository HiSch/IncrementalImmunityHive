// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import { releaseFilesPlugin } from './build/release-files-plugin.ts';
import { serviceWorkerPlugin } from './build/service-worker-plugin.ts';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

export default defineConfig({
  // Relative base so the build works on GitHub Pages (sub-path) and any other static host.
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  oxc: {
    jsx: { runtime: 'automatic', importSource: 'preact' },
  },
  build: {
    // Vite's module preload polyfill is third-party code; we target browsers that
    // support modulepreload natively, so nothing but our own code and Preact ships.
    modulePreload: { polyfill: false },
    sourcemap: false,
  },
  plugins: [releaseFilesPlugin(), serviceWorkerPlugin()],
  test: {
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
