// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { exportSave } from '../../src/persistence/codec';
import { migrate } from '../../src/persistence/migrate';
import { openGame } from './helpers';

// The player's browser font size at 200 % (WCAG 2.2, 1.4.4).
test.use({ launchOptions: { args: ['--blink-settings=defaultFontSize=32'] } });

test('stays usable with text at 200 %', async ({ page }) => {
  const fixture = new URL('../unit/fixtures/save-v4.json', import.meta.url);
  const save = migrate(JSON.parse(readFileSync(fixture, 'utf8')));
  await openGame(page);
  await page.getByRole('link', { name: 'Options' }).click();
  await page.getByLabel('Export text to import').fill(exportSave(save));
  await page.getByRole('button', { name: 'Import' }).click();
  await expect(page.getByTestId('import-message')).toHaveText('Game imported.');

  for (const name of ['Hive', 'Colony', 'Battle', 'Story', 'Options', 'Credits']) {
    await page.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('link', { name, exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, name).toBeLessThanOrEqual(0);
  }
});
