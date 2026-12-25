// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from '@playwright/test';
import { assignFirst, ONE_OFFSPRING_MS, openGame } from './helpers';

test.beforeEach(async ({ page }) => {
  await openGame(page);
});

test('sends three defenders against the first wave and replays the log', async ({ page }) => {
  await page.clock.runFor(ONE_OFFSPRING_MS * 3);
  await assignFirst(page, 3, 'Defender');

  await page.getByRole('link', { name: 'Battle' }).click();
  await expect(page.getByRole('heading', { name: 'Squad (3/3)' })).toBeVisible();
  await expect(page.getByTestId('squad-member')).toHaveCount(3);
  await expect(page.getByTestId('wave-preview')).toContainText('3× Rhinal virion');

  await page.getByTestId('fight').click();
  await expect(page.getByTestId('fight-status')).toContainText('recovers');
  await expect(page.getByTestId('last-battle').getByTestId('hp-row')).toHaveCount(6);
  await page.getByRole('button', { name: 'Skip to the end' }).click();
  await expect(page.getByTestId('battle-outcome')).toContainText('Victory');
  await expect(page.getByRole('list', { name: 'Battle log' })).toContainText('destroyed');
  await expect(page.getByTestId('antigens')).toHaveText('1');
  await expect(page.getByTestId('wave-number')).toHaveText('Wave 2');

  // The squad rests before the next battle.
  await expect(page.getByTestId('fight')).toBeDisabled();
  await page.clock.runFor(31_000);
  await expect(page.getByTestId('fight')).toBeEnabled();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  for (const button of await page.getByRole('button').all()) {
    expect((await button.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
});
