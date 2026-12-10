// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/**
 * Files that every release must carry next to the game, so that anyone who
 * receives the build also receives the licenses, the additional §7(b) term
 * and the third-party notices.
 */
export const RELEASE_FILES = [
  'LICENSE',
  'LICENSE-ADDITIONAL-TERMS.md',
  'THIRD_PARTY_NOTICES.md',
  'CREDITS.md',
  'LICENSES/AGPL-3.0-or-later.txt',
  'LICENSES/CC-BY-SA-4.0.txt',
  'LICENSES/CC0-1.0.txt',
] as const;

export function releaseFilesPlugin(): Plugin {
  return {
    name: 'iih-release-files',
    apply: 'build',
    generateBundle() {
      for (const file of RELEASE_FILES) {
        this.emitFile({
          type: 'asset',
          fileName: file,
          source: readFileSync(new URL(`../${file}`, import.meta.url)),
        });
      }
    },
  };
}
